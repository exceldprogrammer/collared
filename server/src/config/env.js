// Validates every environment variable at start-up. If anything is missing or
// malformed the process exits before serving a single request.
import './loadEnvFile.js';
import { z } from 'zod';

const nonEmpty = z.string().trim().min(1, 'is required');

// "NAME=" with nothing after it counts as not set.
const optional = (rule) => z.preprocess((v) => (v === '' ? undefined : v), rule.optional());

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535),
    DATABASE_URL: nonEmpty.regex(/^postgres(ql)?:\/\//, 'must be a postgres:// URL'),
    CLIENT_ORIGIN: z.url().refine((v) => !v.endsWith('/'), 'must not end with a slash'),

    // How customers pay: straight into a bank account, or on Paystack's page.
    PAYMENT_METHOD: z.enum(['transfer', 'paystack']).default('transfer'),
    TRANSFER_BANK_NAME: nonEmpty.default('OPay'),
    TRANSFER_ACCOUNT_NUMBER: optional(
      z
        .string()
        .trim()
        .regex(/^\d{10}$/, 'must be 10 digits'),
    ),
    TRANSFER_ACCOUNT_NAME: optional(nonEmpty),

    // Only needed when PAYMENT_METHOD=paystack.
    PAYSTACK_SECRET_KEY: optional(
      nonEmpty.regex(/^sk_(test|live)_/, 'must start with sk_test_ or sk_live_'),
    ),
    PAYSTACK_CALLBACK_URL: optional(z.url()),

    RESEND_API_KEY: nonEmpty,
    EMAIL_FROM: nonEmpty,
    // Resend only delivers test mail to an exact match of the account's address.
    OWNER_EMAIL: z.email().toLowerCase(),

    CLOUDINARY_CLOUD_NAME: nonEmpty,
    CLOUDINARY_API_KEY: nonEmpty,
    CLOUDINARY_API_SECRET: nonEmpty,

    // Number of proxies in front of the server (1 on Render/Railway, 0 locally).
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  })
  .superRefine((e, ctx) => {
    const problem = (name, message) => ctx.addIssue({ code: 'custom', path: [name], message });
    const production = e.NODE_ENV === 'production';

    if (e.PAYMENT_METHOD === 'transfer') {
      // In development the shop still runs without these; checkout is just off.
      for (const name of ['TRANSFER_ACCOUNT_NUMBER', 'TRANSFER_ACCOUNT_NAME']) {
        if (production && !e[name]) problem(name, 'is required');
      }
      return;
    }
    if (!e.PAYSTACK_CALLBACK_URL) problem('PAYSTACK_CALLBACK_URL', 'is required');
    if (!e.PAYSTACK_SECRET_KEY) problem('PAYSTACK_SECRET_KEY', 'is required');
    // Test keys in development, live keys only in production.
    else if (production && !e.PAYSTACK_SECRET_KEY.startsWith('sk_live_')) {
      problem('PAYSTACK_SECRET_KEY', 'production must use a live Paystack key (sk_live_...)');
    } else if (!production && !e.PAYSTACK_SECRET_KEY.startsWith('sk_test_')) {
      problem('PAYSTACK_SECRET_KEY', 'live keys are only allowed when NODE_ENV=production');
    }
  });

const result = schema.safeParse(process.env);

if (!result.success) {
  // Print only variable names and the rule they broke, never the values.
  console.error('Invalid environment configuration:');
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join('.') || '(root)'}: ${issue.message}`);
  }
  process.exit(1);
}

const { data } = result;

export const env = Object.freeze({
  ...data,
  // Half-filled details count as not set, so a customer never sees a number without a name.
  transferAccount:
    data.PAYMENT_METHOD === 'transfer'
      ? {
          bankName: data.TRANSFER_BANK_NAME,
          accountNumber: data.TRANSFER_ACCOUNT_NAME && data.TRANSFER_ACCOUNT_NUMBER,
          accountName: data.TRANSFER_ACCOUNT_NAME,
        }
      : undefined,
  isProduction: data.NODE_ENV === 'production',
  paystackMode: data.PAYSTACK_SECRET_KEY?.startsWith('sk_live_') ? 'LIVE' : 'TEST',
});
