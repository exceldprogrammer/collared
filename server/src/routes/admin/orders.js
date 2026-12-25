import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { ORDER_STATUSES } from '../../config/constants.js';
import { confirmTransfer, rejectTransfer } from '../../repos/orders.js';
import {
  listOrders,
  countWaiting,
  getOrderForAdmin,
  advanceOrder,
  PAGE_SIZE,
} from '../../repos/adminOrders.js';

const listQuery = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
const idParams = z.object({ id: z.coerce.number().int().positive().max(2147483647) });

export function adminOrdersRouter({ pool, notifier, log, takesTransfers }) {
  const router = Router();

  async function load(id) {
    const order = await getOrderForAdmin(pool, id);
    // Paystack confirms its own payments; only a reported transfer is confirmed by hand.
    if (order && !takesTransfers && !order.transferClaimedAt) order.canConfirmPayment = false;
    return order;
  }

  // For the number on the Orders tab.
  router.get('/waiting', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await countWaiting(pool));
  });

  // Payments to check first, then newest first. Optional status filter.
  router.get('/', validate({ query: listQuery }), async (req, res) => {
    const { status, page } = req.valid.query;
    const { orders, total } = await listOrders(pool, { status, page });
    res.set('Cache-Control', 'no-store');
    res.json({ orders, total, page, pageSize: PAGE_SIZE });
  });

  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const order = await load(req.valid.params.id);
    if (!order) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    res.set('Cache-Control', 'no-store');
    res.json({ order });
  });

  // The owner has seen the money in the bank account.
  router.post('/:id/confirm-payment', validate({ params: idParams }), async (req, res) => {
    const { id } = req.valid.params;
    const { result, reference } = await confirmTransfer(pool, id, { takesTransfers });
    if (result !== 'paid') {
      const error =
        result === 'stock_gone'
          ? 'These shirts have since sold out. Add stock and try again, or refund the customer.'
          : 'This order can no longer be marked as paid.';
      return res.status(409).json({ error, requestId: req.id });
    }
    log.info(`[${req.id}] Transfer for order ${id} confirmed`);
    notifier.transferConfirmed(reference).catch(() => {});
    res.json({ order: await load(id) });
  });

  // The money never arrived: cancel and put the shirts back on sale.
  router.post('/:id/reject-payment', validate({ params: idParams }), async (req, res) => {
    const { id } = req.valid.params;
    if (!(await rejectTransfer(pool, id))) {
      return res
        .status(409)
        .json({ error: 'Only orders waiting for a check can be cancelled.', requestId: req.id });
    }
    log.info(`[${req.id}] Transfer for order ${id} rejected`);
    res.json({ order: await load(id) });
  });

  // The shirts have left for the customer's room.
  router.post('/:id/send', validate({ params: idParams }), async (req, res) => {
    const { id } = req.valid.params;
    const reference = await advanceOrder(pool, id, 'sent');
    if (!reference) {
      return res
        .status(409)
        .json({ error: 'Only paid orders can be marked as sent.', requestId: req.id });
    }
    log.info(`[${req.id}] Order ${id} marked sent`);
    notifier.orderSent(reference).catch(() => {});
    res.json({ order: await load(id) });
  });

  router.post('/:id/deliver', validate({ params: idParams }), async (req, res) => {
    const ok = await advanceOrder(pool, req.valid.params.id, 'delivered');
    if (!ok) {
      return res
        .status(409)
        .json({ error: 'Only paid orders can be marked as delivered.', requestId: req.id });
    }
    log.info(`[${req.id}] Order ${req.valid.params.id} marked delivered`);
    res.json({ order: await load(req.valid.params.id) });
  });

  return router;
}
