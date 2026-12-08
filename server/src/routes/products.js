import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import {
  listActiveProducts,
  getActiveProductBySlug,
  getActiveProductsByIds,
} from '../repos/products.js';

const slugParams = z.object({
  slug: z
    .string()
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
});

// ?ids=1,2,3 -> [1, 2, 3]; at most 20 positive integers.
const lookupQuery = z.object({
  ids: z
    .string()
    .max(200)
    .transform((s) => s.split(','))
    .pipe(z.array(z.coerce.number().int().positive().max(2147483647)).min(1).max(20))
    .transform((ids) => [...new Set(ids)]),
});

export function productsRouter({ pool }) {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json({ products: await listActiveProducts(pool) });
  });

  // Registered before /:slug so "lookup" is never treated as a slug.
  router.get('/lookup', validate({ query: lookupQuery }), async (req, res) => {
    res.json({ products: await getActiveProductsByIds(pool, req.valid.query.ids) });
  });

  router.get('/:slug', validate({ params: slugParams }), async (req, res) => {
    const product = await getActiveProductBySlug(pool, req.valid.params.slug);
    if (!product) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    res.json({ product });
  });

  return router;
}
