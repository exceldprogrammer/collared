// Paying by bank transfer: the customer reports it, the owner confirms or rejects it.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import {
  TEST_DB,
  setup,
  resetDb,
  addAdmin,
  addProduct,
  sizeRow,
  customer,
  createFakeMailer,
  ADMIN,
  ORIGIN,
} from './helpers.js';
import { createNotifier } from '../src/services/notifications.js';
import { explain } from '../src/services/email.js';
import { expireStaleOrders } from '../src/repos/orders.js';

const log = { info() {}, warn() {}, error() {} };
const account = { bankName: 'OPay', accountNumber: '0000000000', accountName: 'Test Owner' };

describe.skipIf(!TEST_DB)('bank transfer', () => {
  let pool, app, mailer, auth, productId;

  beforeAll(() => {
    mailer = createFakeMailer();
    ({ pool, app } = setup({
      transferAccount: account,
      notifier: (p) =>
        createNotifier({
          pool: p,
          mailer,
          ownerAddress: 'owner@example.com',
          adminUrl: `${ORIGIN}/admin/orders`,
          log,
        }),
    }));
  });
  beforeEach(async () => {
    await resetDb(pool);
    await addAdmin(pool);
    mailer.sent.length = 0;
    mailer.fail = false;
    productId = await addProduct(pool, { slug: 'white', priceKobo: 850000, stock: { M: 3 } });
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send(ADMIN);
    auth = { cookie: res.headers['set-cookie'][0].split(';')[0], csrf: res.body.csrfToken };
  });
  afterAll(async () => {
    await resetDb(pool);
    await pool.end();
  });

  const as = (req) =>
    req.set('Cookie', auth.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', auth.csrf);
  const place = async (quantity = 2) =>
    (
      await request(app)
        .post('/api/orders')
        .send({ customer, items: [{ productId, size: 'M', quantity }] })
        .expect(201)
    ).body.reference;
  const claim = (ref) => request(app).post(`/api/orders/${ref}/transferred`);
  const status = async (ref) => (await request(app).get(`/api/orders/${ref}`)).body.order;
  const adminId = async (ref) =>
    (await pool.query('SELECT id FROM orders WHERE reference = $1', [ref])).rows[0].id;
  const expire = async (ref) => {
    await pool.query(
      `UPDATE orders SET expires_at = now() - interval '1 min' WHERE reference = $1`,
      [ref],
    );
    await expireStaleOrders(pool);
  };

  it('shows the account until the customer reports the transfer, and holds the stock', async () => {
    const ref = await place();
    expect(await status(ref)).toMatchObject({ status: 'pending_payment', transfer: account });

    await claim(ref).expect(200);
    const after = await status(ref);
    expect(after.status).toBe('transfer_claimed');
    expect(after.transfer).toBeUndefined();
    // Waiting for the owner never expires, and is not a sale yet.
    await expire(ref);
    expect((await status(ref)).status).toBe('transfer_claimed');
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 3, reserved: 2 });
  });

  it('emails the owner the customer details once, even if the button is pressed twice', async () => {
    const ref = await place();
    await claim(ref).expect(200);
    await claim(ref).expect(200);
    await expect.poll(() => mailer.sent.length).toBe(1);
    const msg = mailer.sent[0];
    expect(msg.to).toBe('owner@example.com');
    for (const text of [customer.name, customer.phone, customer.email, '₦17,500', ref]) {
      expect(msg.text).toContain(text);
    }
  });

  it('still records the transfer when email is down', async () => {
    mailer.fail = true;
    const ref = await place();
    await claim(ref).expect(200);
    expect((await status(ref)).status).toBe('transfer_claimed');
  });

  it('only the admin can confirm; confirming sells the stock and sends the receipt', async () => {
    const ref = await place();
    await claim(ref).expect(200);
    const id = await adminId(ref);
    await request(app)
      .post(`/api/admin/orders/${id}/confirm-payment`)
      .set('Origin', ORIGIN)
      .expect(401);

    const res = await as(request(app).post(`/api/admin/orders/${id}/confirm-payment`)).expect(200);
    expect(res.body.order).toMatchObject({ status: 'paid', canMarkDelivered: true });
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 1, reserved: 0 });
    await expect.poll(() => mailer.sent.map((m) => m.to)).toContain(customer.email);
    // A second click cannot sell the stock twice, and a paid order cannot be rejected.
    await as(request(app).post(`/api/admin/orders/${id}/confirm-payment`)).expect(409);
    await as(request(app).post(`/api/admin/orders/${id}/reject-payment`)).expect(409);
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 1, reserved: 0 });
  });

  it('sends the owner a test email, or says why it could not', async () => {
    await request(app).post('/api/admin/emails/test').expect(401);
    const ok = await as(request(app).post('/api/admin/emails/test')).expect(200);
    expect(ok.body.to).toBe('owner@example.com');
    expect(mailer.sent.map((m) => m.to)).toEqual(['owner@example.com']);

    mailer.fail = true;
    const bad = await as(request(app).post('/api/admin/emails/test')).expect(502);
    expect(bad.body.error).toContain('could not be sent');
  });

  it('names the setting to fix from the reason Resend gives', () => {
    expect(explain('validation_error: API key is invalid')).toContain('RESEND_API_KEY');
    expect(
      explain(
        'validation_error: You can only send testing emails to your own email address (a@b.c). To send emails to other recipients, please verify a domain',
      ),
    ).toContain('OWNER_EMAIL');
    expect(explain('validation_error: The gmail.com domain is not verified.')).toContain(
      'EMAIL_FROM',
    );
    expect(explain('validation_error: Invalid `from` field.')).toContain('EMAIL_FROM');
  });

  it('sent sits between paid and delivered, and emails the customer once', async () => {
    const ref = await place();
    await claim(ref).expect(200);
    const id = await adminId(ref);
    const step = (name) => as(request(app).post(`/api/admin/orders/${id}/${name}`));
    await step('send').expect(409); // not paid yet
    await step('confirm-payment').expect(200);
    const sent = await step('send').expect(200);
    expect(sent.body.order).toMatchObject({
      status: 'sent',
      canMarkSent: false,
      canMarkDelivered: true,
    });
    expect(sent.body.order.sentAt).not.toBeNull();
    await step('send').expect(409);
    await claim(ref).expect(200); // the button does nothing by now
    expect((await status(ref)).status).toBe('sent');
    const notices = () => mailer.sent.filter((m) => m.subject.includes('on its way'));
    await expect.poll(() => notices().map((m) => m.to)).toEqual([customer.email]);
    const done = await step('deliver').expect(200);
    expect(done.body.order.status).toBe('delivered');
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 1, reserved: 0 });
  });

  it('lists each customer once, by phone, with paid totals and full history', async () => {
    const first = await place(1);
    await claim(first).expect(200);
    await as(request(app).post(`/api/admin/orders/${await adminId(first)}/confirm-payment`)).expect(
      200,
    );
    await request(app)
      .post('/api/orders')
      .send({
        customer: { ...customer, name: 'Ada New Name', room: 'C1' },
        items: [{ productId, size: 'M', quantity: 1 }],
      })
      .expect(201);
    await request(app)
      .post('/api/orders')
      .send({
        customer: { ...customer, name: 'Bola', phone: '08087654321' },
        items: [{ productId, size: 'M', quantity: 1 }],
      })
      .expect(201);

    await request(app).get('/api/admin/customers').expect(401);
    const { customers } = (await as(request(app).get('/api/admin/customers')).expect(200)).body;
    expect(customers.map((c) => c.name)).toEqual(['Bola', 'Ada New Name']);
    expect(customers[1]).toMatchObject({ room: 'C1', orders: 2, paidOrders: 1, paidKobo: 900000 });
    expect(customers[0]).toMatchObject({ orders: 1, paidOrders: 0, paidKobo: 0 });

    const one = await as(request(app).get(`/api/admin/customers/${customers[1].id}`)).expect(200);
    expect(one.body.customer).toMatchObject({ orders: 2, paidOrders: 1, paidKobo: 900000 });
    expect(one.body.customer.history.map((o) => o.status)).toEqual(['pending_payment', 'paid']);
    await as(request(app).get('/api/admin/customers/999')).expect(404);
  });

  it('rejecting cancels the order and puts the shirts back on sale', async () => {
    const ref = await place();
    await claim(ref).expect(200);
    const id = await adminId(ref);
    const res = await as(request(app).post(`/api/admin/orders/${id}/reject-payment`)).expect(200);
    expect(res.body.order.status).toBe('cancelled');
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 3, reserved: 0 });
    await as(request(app).post(`/api/admin/orders/${id}/confirm-payment`)).expect(409);
  });

  it('a transfer reported after the hold ran out takes the stock back if it is free', async () => {
    const ref = await place();
    await expire(ref);
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 3, reserved: 0 });
    await claim(ref).expect(200);
    expect((await status(ref)).status).toBe('transfer_claimed');
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 3, reserved: 2 });
  });

  it('a late transfer with no stock left warns the owner instead of overselling', async () => {
    const ref = await place();
    await expire(ref);
    await place(3);
    await claim(ref).expect(200);
    expect(await status(ref)).toMatchObject({ status: 'expired', transferClaimed: true });
    await expect.poll(() => mailer.sent.at(-1)?.text ?? '').toContain('sold out before they paid');
    const id = await adminId(ref);
    await as(request(app).post(`/api/admin/orders/${id}/confirm-payment`)).expect(409);
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 3, reserved: 3 });
  });

  it('takes no orders while the account number is missing', async () => {
    const { pool: p, app: off } = setup({ transferAccount: { bankName: 'OPay' } });
    await request(off)
      .post('/api/orders')
      .send({ customer, items: [{ productId, size: 'M', quantity: 1 }] })
      .expect(503);
    expect(await sizeRow(pool, productId, 'M')).toEqual({ stock: 3, reserved: 0 });
    await p.end();
  });

  it('unknown references are 404', async () => {
    await claim('CLRD-0123456789abcdef').expect(404);
  });
});
