// Checkout, payment and stock rules. These are the money-critical paths.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import {
  TEST_DB,
  setup,
  resetDb,
  addProduct,
  sizeRow,
  customer,
  sign,
  chargeSuccess,
} from './helpers.js';
import { expireStaleOrders } from '../src/repos/orders.js';

describe.skipIf(!TEST_DB)('checkout and payments', () => {
  let pool, app, paystack;

  beforeAll(() => {
    ({ pool, app, paystack } = setup());
  });
  beforeEach(async () => {
    await resetDb(pool);
    paystack.initCalls.length = 0;
    paystack.failInit = false;
    paystack.verifyResults.clear();
  });
  afterAll(async () => {
    await resetDb(pool);
    await pool.end();
  });

  const order = (items, c = customer) =>
    request(app).post('/api/orders').send({ customer: c, items });

  const webhook = (body, signature = sign(body)) =>
    request(app)
      .post('/api/paystack/webhook')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', signature)
      .send(body);

  const orderRow = async (reference) =>
    (await pool.query('SELECT * FROM orders WHERE reference = $1', [reference])).rows[0];

  it('prices the order from the database and ignores prices sent by the client', async () => {
    const id = await addProduct(pool, { slug: 'a', priceKobo: 850000, stock: { M: 5 } });
    const res = await request(app)
      .post('/api/orders')
      .send({
        customer,
        items: [{ productId: id, size: 'M', quantity: 2, priceKobo: 1, unitPrice: 1 }],
        totalKobo: 100,
        subtotal: 1,
      })
      .expect(201);

    expect(res.body.reference).toMatch(/^CLRD-[0-9a-f]{16}$/);
    expect(res.body.authorizationUrl).toMatch(/^https:\/\/checkout\.paystack\.com\//);
    const row = await orderRow(res.body.reference);
    expect(row.subtotal_kobo).toBe(1700000);
    expect(row.delivery_kobo).toBe(50000);
    expect(row.total_kobo).toBe(1750000);
    expect(row.status).toBe('pending_payment');
    expect(paystack.initCalls[0].amountKobo).toBe(1750000);
    expect(paystack.initCalls[0].callbackUrl).toBe(
      `http://localhost:5173/order/${res.body.reference}`,
    );
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 5, reserved: 2 });
  });

  it('keeps where the customer wants to be messaged, and refuses a bad name', async () => {
    const id = await addProduct(pool, { slug: 'contact', stock: { M: 9 } });
    const items = [{ productId: id, size: 'M', quantity: 1 }];
    const saved = async (contact) => {
      const res = await order(items, { ...customer, ...contact }).expect(201);
      const row = await orderRow(res.body.reference);
      return [row.contact_app, row.contact_handle];
    };
    expect(await saved({})).toEqual(['whatsapp', null]);
    // A handle left over from another choice is dropped.
    expect(await saved({ contactApp: 'whatsapp', contactHandle: 'x y' })).toEqual([
      'whatsapp',
      null,
    ]);
    expect(await saved({ contactApp: 'telegram', contactHandle: ' @Ada_Obi ' })).toEqual([
      'telegram',
      'ada_obi',
    ]);
    expect(await saved({ contactApp: 'telegram', contactHandle: '+234 801 234 5678' })).toEqual([
      'telegram',
      '08012345678',
    ]);
    expect(await saved({ contactApp: 'snapchat', contactHandle: 'ada.obi' })).toEqual([
      'snapchat',
      'ada.obi',
    ]);
    for (const contact of [
      { contactApp: 'telegram' },
      { contactApp: 'snapchat', contactHandle: 'two words' },
    ]) {
      const bad = await order(items, { ...customer, ...contact }).expect(400);
      expect(Object.keys(bad.body.fields)).toEqual(['contactHandle']);
    }
    await order(items, { ...customer, contactApp: 'fax' }).expect(400);
  });

  it('normalises +234 phone numbers and rejects bad input with plain messages', async () => {
    const id = await addProduct(pool, { slug: 'a', stock: { M: 5 } });
    const ok = await order([{ productId: id, size: 'M', quantity: 1 }], {
      ...customer,
      phone: '+234 801 234 5678',
    }).expect(201);
    expect((await orderRow(ok.body.reference)).phone).toBe('08012345678');

    const bad = await order([{ productId: id, size: 'M', quantity: 1 }], {
      ...customer,
      phone: '12345',
      hostel: 'Not a hostel',
      room: 'B2<script>',
    }).expect(400);
    expect(bad.body.fields).toEqual({
      phone: 'Enter an 11-digit Nigerian phone number, like 08012345678',
      hostel: 'Choose your hostel.',
      room: 'Enter your room number, like B204 (letters, numbers, spaces or hyphens).',
    });

    await order([{ productId: id, size: 'M', quantity: 6 }]).expect(400);
    await order([{ productId: id, size: 'XXXL', quantity: 1 }]).expect(400);
    // Two lines of 3 for the same size merge to 6, which is over the limit.
    await order([
      { productId: id, size: 'M', quantity: 3 },
      { productId: id, size: 'M', quantity: 3 },
    ]).expect(400);
  });

  it('rejects out-of-stock and inactive products without reserving anything', async () => {
    const id = await addProduct(pool, { slug: 'a', stock: { M: 1, L: 0 } });
    const hidden = await addProduct(pool, { slug: 'h', stock: { M: 5 }, active: false });
    await order([{ productId: id, size: 'M', quantity: 2 }]).expect(409);
    await order([{ productId: id, size: 'L', quantity: 1 }]).expect(409);
    await order([{ productId: id, size: 'S', quantity: 1 }]).expect(409); // no row at all
    await order([{ productId: hidden, size: 'M', quantity: 1 }]).expect(409);
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 0 });
  });

  it('cannot oversell: two simultaneous orders for the last item, exactly one wins', async () => {
    const id = await addProduct(pool, { slug: 'a', stock: { M: 1 } });
    const items = [{ productId: id, size: 'M', quantity: 1 }];
    const results = await Promise.all([order(items), order(items), order(items)]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409]);
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 1 });
  });

  it('releases the reservation if Paystack cannot start the payment', async () => {
    const id = await addProduct(pool, { slug: 'a', stock: { M: 3 } });
    paystack.failInit = true;
    const res = await order([{ productId: id, size: 'M', quantity: 2 }]).expect(502);
    expect(res.body.error).toBe('Something went wrong. Try again.');
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 3, reserved: 0 });
    const { rows } = await pool.query('SELECT status FROM orders');
    expect(rows[0].status).toBe('cancelled');
  });

  describe('webhook', () => {
    let id, reference;
    beforeEach(async () => {
      id = await addProduct(pool, { slug: 'a', priceKobo: 850000, stock: { M: 3 } });
      const res = await order([{ productId: id, size: 'M', quantity: 2 }]).expect(201);
      reference = res.body.reference;
      paystack.verifyResults.set(reference, { amount: 1750000 });
    });

    it('rejects a bad signature and changes nothing', async () => {
      const body = chargeSuccess(reference);
      await webhook(body, sign(body, 'sk_test_wrong')).expect(401);
      await webhook(body, 'not-hex').expect(401);
      await request(app).post('/api/paystack/webhook').send(body).expect(401); // no header
      expect((await orderRow(reference)).status).toBe('pending_payment');
    });

    it('marks paid only after signature AND verify succeed; stock moves from reserved to sold', async () => {
      await webhook(chargeSuccess(reference)).expect(200);
      const row = await orderRow(reference);
      expect(row.status).toBe('paid');
      expect(row.paid_at).not.toBeNull();
      expect(row.paystack_transaction_id).toBe('1234');
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 0 });
    });

    it('a duplicate webhook is a no-op', async () => {
      const body = chargeSuccess(reference);
      await webhook(body).expect(200);
      await webhook(body).expect(200);
      await webhook(chargeSuccess(reference, 999)).expect(200); // different event, same order
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 0 });
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM processed_webhook_events');
      expect(rows[0].n).toBe(2);
    });

    it('a wrong amount does not mark the order paid', async () => {
      paystack.verifyResults.set(reference, { amount: 1749999 });
      await webhook(chargeSuccess(reference)).expect(200);
      expect((await orderRow(reference)).status).toBe('pending_payment');
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 3, reserved: 2 });
    });

    it('a failed or non-NGN verify result does not mark the order paid', async () => {
      paystack.verifyResults.set(reference, { amount: 1750000, status: 'failed' });
      await webhook(chargeSuccess(reference, 1)).expect(200);
      paystack.verifyResults.set(reference, { amount: 1750000, currency: 'USD' });
      await webhook(chargeSuccess(reference, 2)).expect(200);
      expect((await orderRow(reference)).status).toBe('pending_payment');
    });

    it('answers 500 (so Paystack retries) when verify cannot be reached', async () => {
      paystack.verifyResults.clear();
      await webhook(chargeSuccess(reference)).expect(500);
      expect((await orderRow(reference)).status).toBe('pending_payment');
      // The retry succeeds once Paystack is reachable again.
      paystack.verifyResults.set(reference, { amount: 1750000 });
      await webhook(chargeSuccess(reference)).expect(200);
      expect((await orderRow(reference)).status).toBe('paid');
    });

    it('a customer back from Paystack is confirmed even if the webhook never comes', async () => {
      const check = () => request(app).post(`/api/orders/${reference}/check`).expect(200);
      paystack.verifyResults.set(reference, { amount: 1750000, status: 'abandoned' });
      await check();
      expect((await orderRow(reference)).status).toBe('pending_payment');
      paystack.verifyResults.set(reference, { amount: 100 });
      await check(); // paid the wrong amount
      expect((await orderRow(reference)).status).toBe('pending_payment');
      paystack.verifyResults.clear();
      await check(); // Paystack is down
      expect((await orderRow(reference)).status).toBe('pending_payment');

      paystack.verifyResults.set(reference, { amount: 1750000 });
      await Promise.all([check(), check(), webhook(chargeSuccess(reference)).expect(200)]);
      expect((await orderRow(reference)).status).toBe('paid');
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 0 });
      await request(app).post('/api/orders/CLRD-0000000000000000/check').expect(404);
    });

    it('expires unpaid orders after their hold and releases stock', async () => {
      await expireStaleOrders(pool);
      expect((await orderRow(reference)).status).toBe('pending_payment'); // not yet due
      await pool.query(`UPDATE orders SET expires_at = now() - interval '1 minute'`);
      expect(await expireStaleOrders(pool)).toBe(1);
      expect((await orderRow(reference)).status).toBe('expired');
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 3, reserved: 0 });
    });

    it('a late payment on an expired order is accepted only if stock is still free', async () => {
      await pool.query(`UPDATE orders SET expires_at = now() - interval '1 minute'`);
      await expireStaleOrders(pool);
      await webhook(chargeSuccess(reference)).expect(200);
      expect((await orderRow(reference)).status).toBe('paid');
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 0 });
    });

    it('a late payment with no stock left is flagged, not marked paid', async () => {
      await pool.query(`UPDATE orders SET expires_at = now() - interval '1 minute'`);
      await expireStaleOrders(pool);
      await pool.query(`UPDATE product_sizes SET stock = 1`);
      await webhook(chargeSuccess(reference)).expect(200);
      expect((await orderRow(reference)).status).toBe('expired');
      expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 1, reserved: 0 });
    });
  });

  it('order lookup returns only what the confirmation page needs', async () => {
    const id = await addProduct(pool, { slug: 'a', stock: { M: 3 } });
    const { body } = await order([{ productId: id, size: 'M', quantity: 1 }]).expect(201);
    const res = await request(app).get(`/api/orders/${body.reference}`).expect(200);
    expect(Object.keys(res.body.order).sort()).toEqual(
      [
        'contactApp',
        'deliveryKobo',
        'hostel',
        'items',
        'paymentMethod',
        'phone',
        'reference',
        'room',
        'status',
        'subtotalKobo',
        'totalKobo',
        'transferClaimed',
      ].sort(),
    );
    expect(res.body.order.status).toBe('pending_payment');
    await request(app).get('/api/orders/CLRD-0000000000000000').expect(404);
    await request(app).get('/api/orders/1').expect(400);
    await request(app).get('/api/orders').expect(404);
  });
});
