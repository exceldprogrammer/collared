import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { listCustomers, getCustomer } from '../../repos/adminCustomers.js';

const idParams = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export function adminCustomersRouter({ pool }) {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ customers: await listCustomers(pool) });
  });

  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const customer = await getCustomer(pool, req.valid.params.id);
    if (!customer) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    res.set('Cache-Control', 'no-store');
    res.json({ customer });
  });

  return router;
}
