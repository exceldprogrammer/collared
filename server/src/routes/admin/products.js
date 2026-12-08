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

const productBody = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  description: z.string().trim().max(2000),
  priceKobo: z.number().int().min(100).max(100_000_000), // ₦1 to ₦1,000,000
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

        const stored = await images.upload(req.file.buffer);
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
