import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { confirmPayment } from '../services/payments.js';
import { checkoutSchema, fieldErrors } from '../domain/checkoutSchema.js';
import {
  createPendingOrder,
  cancelPendingOrder,
  claimTransfer,
  getOrderForConfirmation,
  OrderError,
} from '../repos/orders.js';

// CLRD- is the current prefix; TOBA- is accepted so orders from before the rename still resolve.
const referenceParams = z.object({ reference: z.string().regex(/^(?:CLRD|TOBA)-[0-9a-f]{16}$/) });

/**
 * transferAccount ({ bankName, accountNumber, accountName }) is set when customers
 * pay by bank transfer; when it is undefined they pay on Paystack's page instead.
 */
export function ordersRouter({ pool, paystack, callbackUrl, transferAccount, notifier, log }) {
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

    if (transferAccount && !transferAccount.accountNumber) {
      log.error('Checkout is off: set TRANSFER_ACCOUNT_NUMBER and TRANSFER_ACCOUNT_NAME');
      return res
        .status(503)
        .json({ error: 'Payment is not set up yet. Please try again later.', requestId: req.id });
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

    if (transferAccount) {
      log.info(`[${req.id}] Order ${order.reference} created, awaiting transfer`);
      return res.status(201).json({ reference: order.reference });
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
    // The account to pay into, only while the order is waiting for payment.
    const transfer = order.status === 'pending_payment' ? transferAccount : undefined;
    const paymentMethod = transferAccount ? 'transfer' : 'paystack';
    res.json({ order: { ...order, transfer, paymentMethod } });
  });

  // The customer is back from Paystack: ask it about the payment now, in case its
  // webhook is late. Only Paystack's own answer can mark the order paid.
  router.post('/:reference/check', validate({ params: referenceParams }), async (req, res) => {
    const { reference } = req.valid.params;
    const order = await getOrderForConfirmation(pool, reference);
    if (!order || transferAccount) {
      return res.status(404).json({ error: 'Not found.', requestId: req.id });
    }
    if (order.status === 'pending_payment') {
      try {
        const result = await confirmPayment({ pool, paystack, notifier, log }, { reference });
        log.info(`[${req.id}] Checked payment for ${reference}: ${result}`);
      } catch (err) {
        // Paystack can't be reached: the webhook will still arrive.
        log.warn(`[${req.id}] Could not check ${reference}: ${err.message}`);
      }
    }
    res.json({ ok: true });
  });

  // "I've transferred the money". Tells the owner to check; never marks it paid.
  router.post(
    '/:reference/transferred',
    validate({ params: referenceParams }),
    async (req, res) => {
      const { reference } = req.valid.params;
      const result = transferAccount ? await claimTransfer(pool, reference) : null;
      if (result === null) return res.status(404).json({ error: 'Not found.', requestId: req.id });
      if (result === 'closed') {
        return res.status(409).json({
          error: 'This order was cancelled. Message us if you have already paid.',
          requestId: req.id,
        });
      }
      if (result !== 'already') {
        log.info(`[${req.id}] Transfer reported for ${reference}: ${result}`);
        // Not awaited: a slow email provider must not hold up the customer.
        notifier.transferClaimed(reference, { stockGone: result === 'stock_gone' }).catch(() => {});
      }
      res.json({ ok: true });
    },
  );

  return router;
}
