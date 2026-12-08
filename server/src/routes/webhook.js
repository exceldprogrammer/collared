import crypto from 'node:crypto';
import express, { Router } from 'express';
import { confirmPayment } from '../services/payments.js';

/**
 * Paystack signs each webhook with HMAC-SHA512 of the RAW request body, using
 * our secret key. We recompute it over the exact bytes received (express.raw,
 * not express.json, which would re-serialise and change the bytes) and compare
 * in constant time so the comparison leaks nothing through timing.
 */
export function isValidSignature(rawBody, signatureHeader, secret) {
  if (typeof signatureHeader !== 'string' || !Buffer.isBuffer(rawBody)) return false;
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest();
  let given;
  try {
    given = Buffer.from(signatureHeader, 'hex');
  } catch {
    return false;
  }
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

export function webhookRouter({ pool, paystack, paystackSecret, notifier, log }) {
  const router = Router();

  router.post('/', express.raw({ type: '*/*', limit: '100kb' }), async (req, res) => {
    if (!isValidSignature(req.body, req.get('x-paystack-signature'), paystackSecret)) {
      log.warn(`[${req.id}] Rejected webhook with a bad signature`);
      return res.sendStatus(401);
    }

    let event;
    try {
      event = JSON.parse(req.body.toString('utf8'));
    } catch {
      return res.sendStatus(400);
    }

    // We only act on successful charges; acknowledge everything else.
    const reference = event?.data?.reference;
    if (event?.event !== 'charge.success' || typeof reference !== 'string') {
      return res.sendStatus(200);
    }
    if (!/^(?:CLRD|TOBA)-[0-9a-f]{16}$/.test(reference)) return res.sendStatus(200);

    const eventId = `charge.success:${event.data.id}`;
    // If this throws (e.g. Paystack unreachable), we answer 500 and Paystack retries.
    const result = await confirmPayment({ pool, paystack, notifier, log }, { reference, eventId });
    log.info(`[${req.id}] Webhook for ${reference}: ${result}`);
    res.sendStatus(200);
  });

  return router;
}
