// Security headers, CORS, rate limits and order emails.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { cspHeaderValue } from '../src/config/csp.js';
import { createNotifier } from '../src/services/notifications.js';
import {
  TEST_DB,
  setup,
  resetDb,
  addProduct,
  customer,
  sign,
  chargeSuccess,
  createFakeMailer,
  ORIGIN,
} from './helpers.js';

const fakePool = { query: async () => ({ rows: [] }) };
const noDbApp = (opts = {}) => createApp({ pool: fakePool, clientOrigin: ORIGIN, ...opts });

describe('security headers', () => {
  it('sends the CSP and hardening headers, and hides Express', async () => {
    const res = await request(noDbApp()).get('/api/config/hostels').expect(200);
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(csp).toContain("font-src 'self' https://fonts.gstatic.com");
    expect(csp).toContain("img-src 'self' blob: https://res.cloudinary.com");
    expect(csp).toContain('https://checkout.paystack.com');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('client/vercel.json carries exactly the same CSP as the server', () => {
    const vercel = JSON.parse(readFileSync(new URL('../../client/vercel.json', import.meta.url)));
    const header = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy');
    expect(header.value).toBe(cspHeaderValue());
  });
});

describe('CORS', () => {
  it('allows only the client origin, never a wildcard', async () => {
    const app = noDbApp();
    const ok = await request(app).get('/api/config/hostels').set('Origin', ORIGIN).expect(200);
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN);
    const evil = await request(app)
      .get('/api/config/hostels')
      .set('Origin', 'https://evil.example')
      .expect(200);
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();

    const pre = await request(app)
      .options('/api/orders')
      .set('Origin', ORIGIN)
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);
    expect(pre.headers['access-control-allow-headers']).toContain('X-CSRF-Token');
    await request(app)
      .options('/api/orders')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .expect(403);
  });
});

describe('rate limits', () => {
  it('allows 10 order attempts per 15 minutes per IP, then 429', async () => {
    const app = noDbApp({ rateLimits: true });
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/api/orders').send({});
      expect(res.status).toBe(400); // invalid body, but counted
    }
    const blocked = await request(app).post('/api/orders').send({}).expect(429);
    expect(blocked.body.error).toMatch(/Too many requests/);
  });

  it('allows 5 failed admin logins per 15 minutes per IP, then 429', async () => {
    const app = noDbApp({ rateLimits: true });
    const attempt = () =>
      request(app)
        .post('/api/auth/login')
        .set('Origin', ORIGIN)
        .send({ email: 'x@example.com', password: 'wrong' });
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it('limits order status polling, but allows a full minute of polling', async () => {
    const app = noDbApp({ rateLimits: true });
    const poll = () => request(app).get('/api/orders/CLRD-0000000000000000');
    for (let i = 0; i < 120; i++) expect((await poll()).status).toBe(404);
    expect((await poll()).status).toBe(429);
  });
});

const until = async (check, ms = 2000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('timed out waiting');
};

describe.skipIf(!TEST_DB)('order emails', () => {
  let ctx, mailer;

  beforeAll(() => {
    mailer = createFakeMailer();
    ctx = setup({
      notifier: (pool) =>
        createNotifier({
          pool,
          mailer,
          ownerAddress: 'owner@example.com',
          log: { info() {}, warn() {}, error() {} },
        }),
    });
  });
  beforeEach(async () => {
    await resetDb(ctx.pool);
    mailer.sent.length = 0;
    mailer.fail = false;
  });
  afterAll(async () => {
    await resetDb(ctx.pool);
    await ctx.pool.end();
  });

  async function paidOrder(name = 'Ada Test') {
    const id = await addProduct(ctx.pool, { slug: 'e', priceKobo: 850000, stock: { M: 5 } });
    const { body } = await request(ctx.app)
      .post('/api/orders')
      .send({ customer: { ...customer, name }, items: [{ productId: id, size: 'M', quantity: 2 }] })
      .expect(201);
    ctx.paystack.verifyResults.set(body.reference, { amount: 1750000 });
    const hook = chargeSuccess(body.reference);
    await request(ctx.app)
      .post('/api/paystack/webhook')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', sign(hook))
      .send(hook)
      .expect(200);
    return body.reference;
  }

  it('emails the customer a receipt and the owner a delivery notice when an order is paid', async () => {
    const reference = await paidOrder();
    await until(() => mailer.sent.length === 2);
    const toCustomer = mailer.sent.find((m) => m.to === customer.email);
    const toOwner = mailer.sent.find((m) => m.to === 'owner@example.com');
    expect(toCustomer.subject).toContain(reference);
    expect(toCustomer.text).toContain('₦17,500');
    expect(toCustomer.text).toContain("We'll call you on 08012345678 when we arrive.");
    for (const part of ['size M × 2', 'John Hall, room B204', '08012345678', 'Ada Test']) {
      expect(toOwner.text).toContain(part);
    }
  });

  it('escapes customer-typed text in the HTML email', async () => {
    await paidOrder('Ada <b>Bold</b>');
    await until(() => mailer.sent.length === 2);
    const html = mailer.sent.find((m) => m.to === customer.email).html;
    expect(html).toContain('Ada &lt;b&gt;Bold&lt;/b&gt;');
    expect(html).not.toContain('<b>Bold</b>');
  });

  it('a failing email provider never breaks the payment', async () => {
    mailer.fail = true;
    const reference = await paidOrder();
    await new Promise((r) => setTimeout(r, 100));
    const { rows } = await ctx.pool.query('SELECT status FROM orders WHERE reference = $1', [
      reference,
    ]);
    expect(rows[0].status).toBe('paid');
    expect(mailer.sent).toHaveLength(0);
  });

  it('alerts the owner when a payment amount does not match', async () => {
    const id = await addProduct(ctx.pool, { slug: 'm', stock: { M: 5 } });
    const { body } = await request(ctx.app)
      .post('/api/orders')
      .send({ customer, items: [{ productId: id, size: 'M', quantity: 1 }] })
      .expect(201);
    ctx.paystack.verifyResults.set(body.reference, { amount: 1 });
    const hook = chargeSuccess(body.reference);
    await request(ctx.app)
      .post('/api/paystack/webhook')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', sign(hook))
      .send(hook)
      .expect(200);
    await until(() => mailer.sent.length === 1);
    expect(mailer.sent[0].to).toBe('owner@example.com');
    expect(mailer.sent[0].subject).toContain('ACTION NEEDED');
  });
});
