import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { ORDER_STATUSES } from '../../config/constants.js';
import { listOrders, getOrderForAdmin, markDelivered, PAGE_SIZE } from '../../repos/adminOrders.js';

const listQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
const idParams = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export function adminOrdersRouter({ pool, log }) {
  const router = Router();

  // Newest first, optional status filter.
  router.get('/', validate({ query: listQuery }), async (req, res) => {
    const { status, page } = req.valid.query;
    const { orders, total } = await listOrders(pool, { status, page });
    res.set('Cache-Control', 'no-store');
    res.json({ orders, total, page, pageSize: PAGE_SIZE });
  });

  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const order = await getOrderForAdmin(pool, req.valid.params.id);
    if (!order) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    res.set('Cache-Control', 'no-store');
    res.json({ order });
  });

  router.post('/:id/deliver', validate({ params: idParams }), async (req, res) => {
    const ok = await markDelivered(pool, req.valid.params.id);
    if (!ok) {
      return res
        .status(409)
        .json({ error: 'Only paid orders can be marked as delivered.', requestId: req.id });
    }
    log.info(`[${req.id}] Order ${req.valid.params.id} marked delivered`);
    res.json({ order: await getOrderForAdmin(pool, req.valid.params.id) });
  });

  return router;
}
