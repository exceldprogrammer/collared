import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { SIZES } from '../../config/constants.js';
import { detectImageType } from '../../utils/imageType.js';
import {
  listAllProducts,
  getProductForAdmin,
  createProduct,
  updateProduct,
  setPrice,
  setSoldOut,
  removeProduct,
  countImages,
  addImage,
  replaceImage,
  deleteImage,
  reorderImages,
  AdminProductError,
  MAX_IMAGES,
} from '../../repos/adminProducts.js';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5MB

const idParams = z.object({ id: z.coerce.number().int().positive().max(2147483647) });
const imageParams = idParams.extend({
  imageId: z.coerce.number().int().positive().max(2147483647),
});

const cm = z.number().int().min(1).max(300).nullable();

// ₦1 to ₦1,000,000, or null for a shirt without a price yet.
const price = z.number().int().min(100).max(100_000_000).nullable();
const priceBody = z.object({ priceKobo: price });
const soldOutBody = z.object({ soldOut: z.boolean() });

const productBody = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  description: z.string().trim().max(2000),
  priceKobo: price,
  isNew: z.boolean(),
  isActive: z.boolean(),
  sizes: z
    .array(
      z.object({
        size: z.enum(SIZES),
        stock: z.number().int().min(0).max(10000),
        chestCm: cm,
        lengthCm: cm,
      }),
    )
    .length(SIZES.length)
    .refine((s) => new Set(s.map((x) => x.size)).size === SIZES.length),
});

const reorderBody = z.object({
  imageIds: z.array(z.number().int().positive()).min(1).max(MAX_IMAGES),
});

// Files are held in memory (max 5MB, one file) only long enough to check and
// forward to Cloudinary. Nothing is written to our disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
}).single('image');

function handleError(res, req, err) {
  if (err instanceof AdminProductError) {
    return res.status(err.status).json({ error: err.message, requestId: req.id });
  }
  throw err;
}

export function adminProductsRouter({ pool, images, log }) {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json({ products: await listAllProducts(pool) });
  });

  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const product = await getProductForAdmin(pool, req.valid.params.id);
    if (!product) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    res.json({ product });
  });

  router.post('/', validate({ body: productBody }), async (req, res) => {
    try {
      const id = await createProduct(pool, req.valid.body);
      res.status(201).json({ product: await getProductForAdmin(pool, id) });
    } catch (err) {
      handleError(res, req, err);
    }
  });

  router.put('/:id', validate({ params: idParams, body: productBody }), async (req, res) => {
    try {
      await updateProduct(pool, req.valid.params.id, req.valid.body);
      res.json({ product: await getProductForAdmin(pool, req.valid.params.id) });
    } catch (err) {
      handleError(res, req, err);
    }
  });

  // Change or remove just the price, from the product list.
  router.put('/:id/price', validate({ params: idParams, body: priceBody }), async (req, res) => {
    const { id } = req.valid.params;
    const { priceKobo } = req.valid.body;
    if (!(await setPrice(pool, id, priceKobo))) {
      return res.status(404).json({ error: 'Not found.', requestId: req.id });
    }
    log.info(`[${req.id}] Product ${id} price ${priceKobo === null ? 'removed' : 'changed'}`);
    res.json({ priceKobo });
  });

  // The available / sold out switch.
  router.put(
    '/:id/sold-out',
    validate({ params: idParams, body: soldOutBody }),
    async (req, res) => {
      const { id } = req.valid.params;
      const { soldOut } = req.valid.body;
      if (!(await setSoldOut(pool, id, soldOut))) {
        return res.status(404).json({ error: 'Not found.', requestId: req.id });
      }
      log.info(`[${req.id}] Product ${id} marked ${soldOut ? 'sold out' : 'available'}`);
      res.json({ soldOut });
    },
  );

  router.delete('/:id', validate({ params: idParams }), async (req, res) => {
    const { id } = req.valid.params;
    try {
      const { outcome, publicIds } = await removeProduct(pool, id);
      // Best effort: the shirt is already gone from the shop even if this fails.
      for (const publicId of publicIds) {
        images
          .remove(publicId)
          .catch((e) => log.error(`[${req.id}] Cloudinary delete failed:`, e.message));
      }
      log.info(`[${req.id}] Product ${id} ${outcome}`);
      res.json({ outcome });
    } catch (err) {
      handleError(res, req, err);
    }
  });

  // Best effort: the shop already stopped using the photo, even if this fails.
  const discard = (req, publicId) =>
    images
      .remove(publicId)
      .catch((e) => log.error(`[${req.id}] Cloudinary delete failed:`, e.message));

  /**
   * Reads one image from the request, checks it and stores it. `refuse(req)` may
   * return { status, error } to stop first. Then `done(req, res, stored)` answers.
   */
  const receivePhoto = (refuse, done) => (req, res, next) => {
    upload(req, res, async (err) => {
      try {
        const fail = (status, error) => res.status(status).json({ error, requestId: req.id });
        if (err) {
          const tooBig = err.code === 'LIMIT_FILE_SIZE';
          return fail(400, tooBig ? 'Images must be 5MB or smaller.' : 'Upload one image file.');
        }
        if (!req.file) return fail(400, 'Upload one image file.');
        // Check the actual bytes, not the file name or claimed type.
        if (!detectImageType(req.file.buffer)) return fail(400, 'Use a JPEG, PNG or WebP image.');
        const refused = await refuse(req);
        if (refused) return fail(refused.status, refused.error);

        let stored;
        try {
          stored = await images.upload(req.file.buffer);
        } catch (e) {
          log.error(`[${req.id}] Photo upload failed:`, e.message);
          return fail(
            502,
            'The photo could not be saved. Check that the Cloudinary keys on the server are right, then try again.',
          );
        }
        if (!stored.url.startsWith('https://res.cloudinary.com/')) {
          throw new Error('Unexpected image URL from storage');
        }
        await done(req, res, stored);
      } catch (e) {
        next(e);
      }
    });
  };

  router.post(
    '/:id/images',
    validate({ params: idParams }),
    receivePhoto(
      async (req) => {
        const { id } = req.valid.params;
        if (!(await getProductForAdmin(pool, id))) return { status: 404, error: 'Not found.' };
        if ((await countImages(pool, id)) >= MAX_IMAGES) {
          return { status: 400, error: `A shirt can have at most ${MAX_IMAGES} photos.` };
        }
        return null;
      },
      async (req, res, stored) => {
        const { id } = req.valid.params;
        await addImage(pool, id, stored);
        log.info(`[${req.id}] Image added to product ${id}`);
        res.status(201).json({ product: await getProductForAdmin(pool, id) });
      },
    ),
  );

  router.put(
    '/:id/images/order',
    validate({ params: idParams, body: reorderBody }),
    async (req, res) => {
      try {
        await reorderImages(pool, req.valid.params.id, req.valid.body.imageIds);
        res.json({ product: await getProductForAdmin(pool, req.valid.params.id) });
      } catch (err) {
        handleError(res, req, err);
      }
    },
  );

  // Swap a photo for an edited copy or a different one. It keeps its place.
  router.put(
    '/:id/images/:imageId',
    validate({ params: imageParams }),
    receivePhoto(
      async (req) => {
        const { id, imageId } = req.valid.params;
        const product = await getProductForAdmin(pool, id);
        const found = product?.images.some((i) => i.id === imageId);
        return found ? null : { status: 404, error: 'Not found.' };
      },
      async (req, res, stored) => {
        const { id, imageId } = req.valid.params;
        const oldPublicId = await replaceImage(pool, id, imageId, stored);
        if (!oldPublicId) {
          // Deleted by someone else while this one was uploading.
          discard(req, stored.publicId);
          return res.status(404).json({ error: 'Not found.', requestId: req.id });
        }
        discard(req, oldPublicId);
        log.info(`[${req.id}] Image ${imageId} of product ${id} changed`);
        res.json({ product: await getProductForAdmin(pool, id) });
      },
    ),
  );

  router.delete('/:id/images/:imageId', validate({ params: imageParams }), async (req, res) => {
    const { id, imageId } = req.valid.params;
    const publicId = await deleteImage(pool, id, imageId);
    if (!publicId) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    discard(req, publicId);
    res.json({ product: await getProductForAdmin(pool, id) });
  });

  return router;
}
