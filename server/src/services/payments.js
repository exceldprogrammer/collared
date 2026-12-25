import { applyVerifiedPayment } from '../repos/orders.js';

/**
 * Called by the signature-checked webhook, and when a customer comes back from
 * Paystack (in case the webhook is late). Neither is trusted: it asks Paystack's
 * Verify endpoint about the reference and records the payment only if Paystack says
 * success, in NGN, for this reference. The exact amount is checked against the
 * order total inside the database transaction.
 */
export async function confirmPayment({ pool, paystack, notifier, log }, { reference, eventId }) {
  const payment = await paystack.verify(reference);

  if (
    payment.status !== 'success' ||
    payment.currency !== 'NGN' ||
    payment.reference !== reference
  ) {
    log.warn(`Verify did not confirm ${reference} (status ${payment.status}, ${payment.currency})`);
    return 'not_successful';
  }

  const result = await applyVerifiedPayment(pool, { reference, eventId, payment, log });

  // Emails go out in the background. Not awaited: a slow or failing email
  // provider can never delay or break the payment being recorded.
  if (result === 'paid') {
    notifier.orderPaid(reference).catch(() => {});
  } else if (result === 'needs_attention' || result === 'amount_mismatch') {
    const reason =
      result === 'amount_mismatch'
        ? 'Paystack reported a payment whose amount does not match the order total. The order was NOT marked paid.'
        : 'A payment arrived but the order could not be completed (it expired and the stock is gone, or it was cancelled). Refund the customer or restock.';
    notifier.needsAttention(reference, reason).catch(() => {});
  }
  return result;
}
