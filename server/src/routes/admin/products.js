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

  router.post('/:id/images', validate({ params: idParams }), (req, res, next) => {
    upload(req, res, async (err) => {
      try {
        if (err) {
          const tooBig = err.code === 'LIMIT_FILE_SIZE';
          return res.status(400).json({
            error: tooBig ? 'Images must be 5MB or smaller.' : 'Upload one image file.',
            requestId: req.id,
          });
        }
        const { id } = req.valid.params;
        if (!req.file) {
          return res.status(400).json({ error: 'Upload one image file.', requestId: req.id });
        }
        // Check the actual bytes, not the file name or claimed type.
        if (!detectImageType(req.file.buffer)) {
          return res
            .status(400)
            .json({ error: 'Use a JPEG, PNG or WebP image.', requestId: req.id });
        }
        if (!(await getProductForAdmin(pool, id))) {
          return res.status(404).json({ error: 'Not found.', requestId: req.id });
        }
        if ((await countImages(pool, id)) >= MAX_IMAGES) {
          return res
            .status(400)
            .json({ error: `A shirt can have at most ${MAX_IMAGES} photos.`, requestId: req.id });
        }

        let stored;
        try {
          stored = await images.upload(req.file.buffer);
        } catch (e) {
          log.error(`[${req.id}] Photo upload failed:`, e.message);
          return res.status(502).json({
            error:
              'The photo could not be saved. Check that the Cloudinary keys on the server are right, then try again.',
            requestId: req.id,
          });
        }
        if (!stored.url.startsWith('https://res.cloudinary.com/')) {
          throw new Error('Unexpected image URL from storage');
        }
        await addImage(pool, id, stored);
        log.info(`[${req.id}] Image added to product ${id}`);
        res.status(201).json({ product: await getProductForAdmin(pool, id) });
      } catch (e) {
        next(e);
      }
    });
  });

  router.delete('/:id/images/:imageId', validate({ params: imageParams }), async (req, res) => {
    const { id, imageId } = req.valid.params;
    const publicId = await deleteImage(pool, id, imageId);
    if (!publicId) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    // Best effort: the photo is already gone from the shop even if this fails.
    images
      .remove(publicId)
      .catch((e) => log.error(`[${req.id}] Cloudinary delete failed:`, e.message));
    res.json({ product: await getProductForAdmin(pool, id) });
  });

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

  return router;
}
