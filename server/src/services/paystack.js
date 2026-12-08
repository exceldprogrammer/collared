// Minimal Paystack API client. The secret key stays on the server and is only
// ever sent to api.paystack.co in the Authorization header.
import { z } from 'zod';

const BASE = 'https://api.paystack.co';

const initSchema = z.object({
  status: z.literal(true),
  data: z.object({
    // Only ever redirect customers to Paystack's own checkout page.
    authorization_url: z.string().startsWith('https://checkout.paystack.com/'),
    reference: z.string(),
  }),
});

const verifySchema = z.object({
  status: z.literal(true),
  data: z.object({
    id: z.union([z.number(), z.string()]),
    status: z.string(),
    reference: z.string(),
    amount: z.number().int(),
    currency: z.string(),
  }),
});

export function createPaystackClient(secretKey, fetchImpl = globalThis.fetch) {
  async function call(path, init = {}) {
    const res = await fetchImpl(`${BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      // Log status only; Paystack error bodies can echo request data.
      throw new Error(
        `Paystack ${path.split('/').slice(0, 3).join('/')} failed: HTTP ${res.status}`,
      );
    }
    return body;
  }

  return {
    /** Start a payment. amountKobo comes from the database, never the client. */
    async initialize({ email, amountKobo, reference, callbackUrl }) {
      const body = await call('/transaction/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email,
          amount: amountKobo,
          currency: 'NGN',
          reference,
          callback_url: callbackUrl,
          channels: ['card', 'bank', 'ussd', 'bank_transfer'],
        }),
      });
      const parsed = initSchema.parse(body);
      return { authorizationUrl: parsed.data.authorization_url };
    },

    /** Ask Paystack directly what happened to a transaction. */
    async verify(reference) {
      const body = await call(`/transaction/verify/${encodeURIComponent(reference)}`);
      return verifySchema.parse(body).data;
    },
  };
}
