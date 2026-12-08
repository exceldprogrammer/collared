// Validates every environment variable at start-up. If anything is missing or
// malformed the process exits before serving a single request.
import './loadEnvFile.js';
import { z } from 'zod';

const nonEmpty = z.string().trim().min(1, 'is required');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORT: z.coerce.number().int().min(1).max(65535),
    DATABASE_URL: nonEmpty.regex(/^postgres(ql)?:\/\//, 'must be a postgres:// URL'),
    CLIENT_ORIGIN: z.url().refine((v) => !v.endsWith('/'), 'must not end with a slash'),

    PAYSTACK_SECRET_KEY: nonEmpty.regex(/^sk_(test|live)_/, 'must start with sk_test_ or sk_live_'),
    PAYSTACK_CALLBACK_URL: z.url(),

    RESEND_API_KEY: nonEmpty,
    EMAIL_FROM: nonEmpty,
    OWNER_EMAIL: z.email(),

    CLOUDINARY_CLOUD_NAME: nonEmpty,
    CLOUDINARY_API_KEY: nonEmpty,
    CLOUDINARY_API_SECRET: nonEmpty,

    // Number of proxies in front of the server (1 on Render/Railway, 0 locally).
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  })
  // Test keys in development, live keys only in production.
  .refine((e) => e.NODE_ENV !== 'production' || e.PAYSTACK_SECRET_KEY.startsWith('sk_live_'), {
    message: 'production must use a live Paystack key (sk_live_...)',
    path: ['PAYSTACK_SECRET_KEY'],
  })
  .refine((e) => e.NODE_ENV === 'production' || e.PAYSTACK_SECRET_KEY.startsWith('sk_test_'), {
    message: 'live Paystack keys are only allowed when NODE_ENV=production',
    path: ['PAYSTACK_SECRET_KEY'],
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

export const env = Object.freeze({
  ...result.data,
  isProduction: result.data.NODE_ENV === 'production',
  paystackMode: result.data.PAYSTACK_SECRET_KEY.startsWith('sk_live_') ? 'LIVE' : 'TEST',
});
