import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { checkoutSchema, fieldErrors } from '../domain/checkoutSchema.js';
import {
  createPendingOrder,
  cancelPendingOrder,
  getOrderForConfirmation,
  OrderError,
} from '../repos/orders.js';

// CLRD- is the current prefix; TOBA- is accepted so orders from before the rename still resolve.
const referenceParams = z.object({ reference: z.string().regex(/^(?:CLRD|TOBA)-[0-9a-f]{16}$/) });

export function ordersRouter({ pool, paystack, callbackUrl, log }) {
  const router = Router();

  router.post('/', async (req, res) => {
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Check the highlighted fields.',
        fields: fieldErrors(parsed.error),
        requestId: req.id,
      });
    }

    let order;
    try {
      order = await createPendingOrder(pool, parsed.data);
    } catch (err) {
      if (err instanceof OrderError) {
        return res.status(409).json({ error: err.message, requestId: req.id });
      }
      throw err;
    }

    try {
      const { authorizationUrl } = await paystack.initialize({
        email: order.email,
        amountKobo: order.totalKobo,
        reference: order.reference,
        callbackUrl: `${callbackUrl}/${order.reference}`,
      });
      log.info(`[${req.id}] Order ${order.reference} created, awaiting payment`);
      res.status(201).json({ reference: order.reference, authorizationUrl });
    } catch (err) {
      // Could not start the payment: give the reserved stock straight back.
      log.error(`[${req.id}] Paystack initialise failed for ${order.reference}:`, err.message);
      await cancelPendingOrder(pool, order.id);
      res.status(502).json({ error: 'Something went wrong. Try again.', requestId: req.id });
    }
  });

  // Read-only: the confirmation page polls this. It never changes an order.
  router.get('/:reference', validate({ params: referenceParams }), async (req, res) => {
    const order = await getOrderForConfirmation(pool, req.valid.params.reference);
    if (!order) return res.status(404).json({ error: 'Not found.', requestId: req.id });
    res.set('Cache-Control', 'no-store');
    res.json({ order });
  });

  return router;
}
