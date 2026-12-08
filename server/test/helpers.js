// Shared test setup. Requires TEST_DATABASE_URL pointing at a DISPOSABLE,
// already-migrated database: tests wipe its tables.
import crypto from 'node:crypto';
import argon2 from 'argon2';
import { createPool } from '../src/db/pool.js';
import { createApp } from '../src/app.js';

export const TEST_DB = process.env.TEST_DATABASE_URL;
export const SECRET = 'sk_test_unit_tests_only';

export function createFakePaystack() {
  const fake = {
    initCalls: [],
    failInit: false,
    // What Verify returns per reference; default: success for the given amount.
    verifyResults: new Map(),
    async initialize(args) {
      fake.initCalls.push(args);
      if (fake.failInit) throw new Error('Paystack down');
      return { authorizationUrl: `https://checkout.paystack.com/${args.reference}` };
    },
    async verify(reference) {
      const r = fake.verifyResults.get(reference);
      if (!r) throw new Error('no verify result configured');
      return { id: 1234, reference, currency: 'NGN', status: 'success', ...r };
    },
  };
  return fake;
}

export const ORIGIN = 'http://localhost:5173';

export function createFakeImages() {
  const fake = {
    uploads: [],
    removed: [],
    async upload(buffer) {
      fake.uploads.push(buffer);
      const n = fake.uploads.length;
      return {
        url: `https://res.cloudinary.com/demo/image/upload/t${n}.jpg`,
        publicId: `collared/t${n}`,
      };
    },
    async remove(publicId) {
      fake.removed.push(publicId);
    },
  };
  return fake;
}

export function createFakeMailer() {
  const fake = {
    sent: [],
    fail: false,
    async send(msg) {
      if (fake.fail) throw new Error('email provider down');
      fake.sent.push(msg);
    },
  };
  return fake;
}

/** Options override the test defaults; notifier may be a function (pool) => notifier. */
export function setup(options = {}) {
  const pool = createPool(TEST_DB);
  const paystack = createFakePaystack();
  const images = createFakeImages();
  const app = createApp({
    pool,
    paystack,
    paystackSecret: SECRET,
    callbackUrl: 'http://localhost:5173/order',
    clientOrigin: ORIGIN,
    images,
    rateLimits: false, // tests make many requests from one IP
    ...options,
    notifier: typeof options.notifier === 'function' ? options.notifier(pool) : options.notifier,
  });
  return { pool, paystack, images, app };
}

export async function resetDb(pool) {
  await pool.query(
    `TRUNCATE sessions, admins, processed_webhook_events, order_items, orders, product_images, product_sizes, products
     RESTART IDENTITY CASCADE`,
  );
}

export async function addProduct(pool, { slug, priceKobo = 850000, stock = {}, active = true }) {
  const { rows } = await pool.query(
    `INSERT INTO products (slug, name, price_kobo, is_active) VALUES ($1, $2, $3, $4) RETURNING id`,
    [slug, `Name ${slug}`, priceKobo, active],
  );
  const id = rows[0].id;
  for (const [size, n] of Object.entries(stock)) {
    await pool.query(`INSERT INTO product_sizes (product_id, size, stock) VALUES ($1, $2, $3)`, [
      id,
      size,
      n,
    ]);
  }
  return id;
}

export async function sizeRow(pool, productId, size) {
  const { rows } = await pool.query(
    `SELECT stock, reserved FROM product_sizes WHERE product_id = $1 AND size = $2`,
    [productId, size],
  );
  return rows[0];
}

export const customer = {
  name: 'Ada Test',
  phone: '08012345678',
  email: 'ada@example.com',
  hostel: 'Example Hall A',
  room: 'B204',
};

export function sign(body, secret = SECRET) {
  return crypto.createHmac('sha512', secret).update(body).digest('hex');
}

export function chargeSuccess(reference, transactionId = 555) {
  return JSON.stringify({ event: 'charge.success', data: { id: transactionId, reference } });
}

export const ADMIN = { email: 'owner@example.com', password: 'correct horse battery' };

export async function addAdmin(pool) {
  const hash = await argon2.hash(ADMIN.password, { type: argon2.argon2id });
  await pool.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', [
    ADMIN.email,
    hash,
  ]);
}
