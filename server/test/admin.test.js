// Admin product management, image upload checks and order delivery.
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
  sign,
  chargeSuccess,
  ADMIN,
  ORIGIN,
} from './helpers.js';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(60),
]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WEBP'),
  Buffer.alloc(60),
]);

const sizes = (stock = 2) =>
  ['S', 'M', 'L', 'XL', 'XXL'].map((size) => ({ size, stock, chestCm: 100, lengthCm: 70 }));

const productBody = (over = {}) => ({
  name: 'Admin Shirt',
  slug: 'admin-shirt',
  description: 'Soft cotton.',
  priceKobo: 900000,
  isNew: true,
  isActive: true,
  sizes: sizes(),
  ...over,
});

describe.skipIf(!TEST_DB)('admin', () => {
  let pool, app, images, paystack, auth;

  beforeAll(() => {
    ({ pool, app, images, paystack } = setup());
  });
  beforeEach(async () => {
    await resetDb(pool);
    await addAdmin(pool);
    images.uploads.length = 0;
    images.removed.length = 0;
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send(ADMIN);
    auth = {
      cookie: res.headers['set-cookie'][0].split(';')[0],
      csrf: res.body.csrfToken,
    };
  });
  afterAll(async () => {
    await resetDb(pool);
    await pool.end();
  });

  const as = (req) =>
    req.set('Cookie', auth.cookie).set('Origin', ORIGIN).set('X-CSRF-Token', auth.csrf);

  it('creates, lists and edits products, including inactive ones and the size chart', async () => {
    const created = await as(request(app).post('/api/admin/products'))
      .send(productBody())
      .expect(201);
    const id = created.body.product.id;
    expect(created.body.product.sizes[0]).toEqual({
      size: 'S',
      stock: 2,
      reserved: 0,
      chestCm: 100,
      lengthCm: 70,
    });

    await as(request(app).put(`/api/admin/products/${id}`))
      .send(productBody({ isActive: false, priceKobo: 950000, name: 'Renamed' }))
      .expect(200);
    const list = await as(request(app).get('/api/admin/products')).expect(200);
    expect(list.body.products[0]).toMatchObject({
      name: 'Renamed',
      isActive: false,
      priceKobo: 950000,
    });
    // Inactive products disappear from the shop.
    const shop = await request(app).get('/api/products').expect(200);
    expect(shop.body.products).toHaveLength(0);
  });

  it('rejects bad product data and duplicate slugs', async () => {
    await as(request(app).post('/api/admin/products')).send(productBody()).expect(201);
    const dup = await as(request(app).post('/api/admin/products')).send(productBody()).expect(409);
    expect(dup.body.error).toMatch(/slug/);
    await as(request(app).post('/api/admin/products'))
      .send(productBody({ slug: 'Bad Slug' }))
      .expect(400);
    await as(request(app).post('/api/admin/products'))
      .send(productBody({ slug: 'x', priceKobo: 10.5 }))
      .expect(400);
    await as(request(app).post('/api/admin/products'))
      .send(productBody({ slug: 'y', sizes: sizes().slice(0, 4) }))
      .expect(400);
  });

  it('changes and removes a price; a shirt without one is shown but cannot be bought', async () => {
    const id = await addProduct(pool, { slug: 'priced', priceKobo: 850000, stock: { M: 3 } });
    const setPrice = (priceKobo) =>
      as(request(app).put(`/api/admin/products/${id}/price`)).send({ priceKobo });
    const order = () =>
      request(app)
        .post('/api/orders')
        .send({ customer, items: [{ productId: id, size: 'M', quantity: 1 }] });
    await setPrice(0).expect(400);
    await setPrice(990000).expect(200);
    await setPrice(null).expect(200);

    const shop = await request(app).get('/api/products').expect(200);
    expect(shop.body.products[0]).toMatchObject({ id, priceKobo: null });
    await order().expect(409);
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 3, reserved: 0 });

    await setPrice(700000).expect(200);
    await order().expect(201);
    await as(request(app).put('/api/admin/products/999/price'))
      .send({ priceKobo: null })
      .expect(404);
  });

  it('marks a shirt sold out so nobody can buy it, and keeps its stock', async () => {
    const mark = (soldOut) =>
      as(request(app).put(`/api/admin/products/${id}/sold-out`)).send({ soldOut });
    const id = await addProduct(pool, { slug: 'switch', stock: { M: 5 } });
    const order = () =>
      request(app)
        .post('/api/orders')
        .set('Origin', ORIGIN)
        .send({ customer, items: [{ productId: id, size: 'M', quantity: 1 }] });
    const listed = async () =>
      (await request(app).get('/api/products')).body.products.find((p) => p.id === id);
    expect((await listed()).soldOut).toBe(false);

    await mark('yes').expect(400);
    await mark(true).expect(200);
    expect((await listed()).soldOut).toBe(true);
    const page = await request(app).get('/api/products/switch').expect(200);
    expect(page.body.product.sizes.every((s) => s.available === 0)).toBe(true);
    const cart = await request(app).get(`/api/products/lookup?ids=${id}`).expect(200);
    expect(cart.body.products[0].sizes.every((s) => s.available === 0)).toBe(true);
    await order().expect(409);
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 5, reserved: 0 });

    await mark(false).expect(200);
    await order().expect(201);
  });

  it('charges delivery once per order, however many shirts are in it', async () => {
    const one = await addProduct(pool, { slug: 'five-a', stock: { M: 9 } });
    const two = await addProduct(pool, { slug: 'five-b', stock: { L: 9 } });
    const total = async (items) => {
      const made = await request(app).post('/api/orders').send({ customer, items }).expect(201);
      const { body } = await request(app).get(`/api/orders/${made.body.reference}`).expect(200);
      return [body.order.subtotalKobo, body.order.deliveryKobo, body.order.totalKobo];
    };
    const five = [4250000, 50000, 4300000];
    expect(await total([{ productId: one, size: 'M', quantity: 5 }])).toEqual(five);
    expect(
      await total([
        { productId: one, size: 'M', quantity: 2 },
        { productId: two, size: 'L', quantity: 3 },
      ]),
    ).toEqual(five);
  });

  it('will not lower stock below what unpaid orders are holding', async () => {
    const id = await addProduct(pool, { slug: 'held', stock: { M: 3 } });
    await request(app)
      .post('/api/orders')
      .send({ customer, items: [{ productId: id, size: 'M', quantity: 2 }] })
      .expect(201);
    const body = productBody({ slug: 'held', sizes: sizes(0) });
    const res = await as(request(app).put(`/api/admin/products/${id}`))
      .send(body)
      .expect(409);
    expect(res.body.error).toMatch(/Size M/);
    expect(await sizeRow(pool, id, 'M')).toEqual({ stock: 3, reserved: 2 });
  });

  it('accepts JPEG, PNG and WebP by their bytes; rejects anything else', async () => {
    const id = await addProduct(pool, { slug: 'pics', stock: { M: 1 } });
    const up = (buf, name) =>
      as(request(app).post(`/api/admin/products/${id}/images`)).attach('image', buf, name);

    await up(JPEG, 'a.jpg').expect(201);
    await up(PNG, 'b.png').expect(201);
    const last = await up(WEBP, 'c.webp').expect(201);
    expect(last.body.product.images.map((i) => i.position)).toEqual([0, 1, 2]);

    // A text file renamed to .jpg is rejected: the bytes are checked, not the name.
    const fake = await up(Buffer.from('<?php echo "hi"; ?> padding padding'), 'evil.jpg').expect(
      400,
    );
    expect(fake.body.error).toBe('Use a JPEG, PNG or WebP image.');
    // Over 5MB is rejected.
    const big = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024)]);
    const tooBig = await up(big, 'big.jpg').expect(400);
    expect(tooBig.body.error).toBe('Images must be 5MB or smaller.');
    expect(images.uploads).toHaveLength(3);
  });

  it('says so when the photo store refuses a photo, and saves nothing', async () => {
    const id = await addProduct(pool, { slug: 'no-store' });
    const { upload } = images;
    images.upload = async () => {
      throw new Error('bad key');
    };
    try {
      const res = await as(request(app).post(`/api/admin/products/${id}/images`))
        .attach('image', JPEG, 'a.jpg')
        .expect(502);
      expect(res.body.error).toMatch(/Cloudinary/);
    } finally {
      images.upload = upload;
    }
    const { body } = await as(request(app).get(`/api/admin/products/${id}`)).expect(200);
    expect(body.product.images).toEqual([]);
  });

  it('deletes a shirt nobody ordered, along with its photos', async () => {
    const id = await addProduct(pool, { slug: 'gone', stock: { M: 1 } });
    await as(request(app).post(`/api/admin/products/${id}/images`))
      .attach('image', JPEG, 'a.jpg')
      .expect(201);

    // A valid session without the CSRF token is not enough.
    await request(app)
      .delete(`/api/admin/products/${id}`)
      .set('Cookie', auth.cookie)
      .set('Origin', ORIGIN)
      .expect(403);

    const res = await as(request(app).delete(`/api/admin/products/${id}`)).expect(200);
    expect(res.body.outcome).toBe('deleted');
    expect(images.removed).toEqual(['collared/t1']);
    await as(request(app).get(`/api/admin/products/${id}`)).expect(404);
    await as(request(app).delete(`/api/admin/products/${id}`)).expect(404);
  });

  it('hides a shirt that has orders instead of deleting it', async () => {
    const id = await addProduct(pool, { slug: 'ordered', stock: { M: 3 } });
    await request(app)
      .post('/api/orders')
      .send({ customer, items: [{ productId: id, size: 'M', quantity: 1 }] })
      .expect(201);
    const res = await as(request(app).delete(`/api/admin/products/${id}`)).expect(200);
    expect(res.body.outcome).toBe('hidden');

    const shop = await request(app).get('/api/products').expect(200);
    expect(shop.body.products).toHaveLength(0);
    const kept = await as(request(app).get(`/api/admin/products/${id}`)).expect(200);
    expect(kept.body.product.isActive).toBe(false);
    const orders = await as(request(app).get('/api/admin/orders')).expect(200);
    expect(orders.body.orders).toHaveLength(1);
  });

  it('changes a photo in place, and discards the old file only after that works', async () => {
    const id = await addProduct(pool, { slug: 'change' });
    const other = await addProduct(pool, { slug: 'other' });
    for (const b of [JPEG, PNG]) {
      await as(request(app).post(`/api/admin/products/${id}/images`)).attach('image', b, 'x');
    }
    const get = async () =>
      (await as(request(app).get(`/api/admin/products/${id}`))).body.product.images;
    const [first, second] = await get();
    const change = (productId, imageId, file = WEBP) =>
      as(request(app).put(`/api/admin/products/${productId}/images/${imageId}`)).attach(
        'image',
        file,
        'x',
      );

    await request(app)
      .put(`/api/admin/products/${id}/images/${first.id}`)
      .set('Origin', ORIGIN)
      .expect(401);
    await change(id, first.id, Buffer.from('not a photo')).expect(400);
    await change(other, first.id).expect(404);
    expect(images.uploads).toHaveLength(2);
    expect(images.removed).toEqual([]);

    const res = await change(id, first.id).expect(200);
    const [a, b] = res.body.product.images;
    expect(a.id).toBe(first.id);
    expect(a.url).toMatch(/t3\.jpg$/);
    expect(b).toEqual(second);
    expect(images.removed).toEqual(['collared/t1']);
  });

  it('deletes and reorders images', async () => {
    const id = await addProduct(pool, { slug: 'pics', stock: { M: 1 } });
    for (const b of [JPEG, PNG, WEBP]) {
      await as(request(app).post(`/api/admin/products/${id}/images`))
        .attach('image', b, 'x')
        .expect(201);
    }
    const p = (await as(request(app).get(`/api/admin/products/${id}`))).body.product;
    const [a, b, c] = p.images.map((i) => i.id);

    const re = await as(request(app).put(`/api/admin/products/${id}/images/order`))
      .send({ imageIds: [c, a, b] })
      .expect(200);
    expect(re.body.product.images.map((i) => i.id)).toEqual([c, a, b]);
    await as(request(app).put(`/api/admin/products/${id}/images/order`))
      .send({ imageIds: [c, a] })
      .expect(400);

    await as(request(app).delete(`/api/admin/products/${id}/images/${a}`)).expect(200);
    expect(images.removed).toEqual(['collared/t1']);
    await as(request(app).delete(`/api/admin/products/${id}/images/${a}`)).expect(404);
  });

  it('counts and lists first the payments waiting to be confirmed', async () => {
    const id = await addProduct(pool, { slug: 'waiting', stock: { M: 9 } });
    const refs = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/orders')
        .send({ customer, items: [{ productId: id, size: 'M', quantity: 1 }] })
        .expect(201);
      refs.push(res.body.reference);
    }
    const setStatus = (ref, status) =>
      pool.query('UPDATE orders SET status = $2 WHERE reference = $1', [ref, status]);
    await setStatus(refs[0], 'transfer_claimed');
    await setStatus(refs[1], 'paid');

    await request(app).get('/api/admin/orders/waiting').expect(401);
    const count = await as(request(app).get('/api/admin/orders/waiting')).expect(200);
    expect(count.body).toEqual({ toConfirm: 1, toDeliver: 1 });
    const list = await as(request(app).get('/api/admin/orders')).expect(200);
    expect(list.body.orders.map((o) => o.reference)).toEqual([refs[0], refs[1], refs[2]]);

    // With Paystack on, nobody can mark an unpaid order as paid by hand.
    const byRef = (ref) => list.body.orders.find((o) => o.reference === ref).id;
    const unpaid = await as(request(app).get(`/api/admin/orders/${byRef(refs[2])}`)).expect(200);
    expect(unpaid.body.order.canConfirmPayment).toBe(false);
    await as(request(app).post(`/api/admin/orders/${byRef(refs[2])}/confirm-payment`)).expect(409);
  });

  it('lists orders to deliver above unpaid ones, filters by status, and marks paid orders delivered', async () => {
    const id = await addProduct(pool, { slug: 'o', priceKobo: 850000, stock: { M: 5 } });
    const place = async () =>
      (
        await request(app)
          .post('/api/orders')
          .send({ customer, items: [{ productId: id, size: 'M', quantity: 1 }] })
          .expect(201)
      ).body.reference;
    const first = await place();
    const second = await place();
    paystack.verifyResults.set(first, { amount: 900000 });
    const body = chargeSuccess(first);
    await request(app)
      .post('/api/paystack/webhook')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', sign(body))
      .send(body)
      .expect(200);

    const all = await as(request(app).get('/api/admin/orders')).expect(200);
    expect(all.body.orders.map((o) => o.reference)).toEqual([first, second]);
    const paid = await as(request(app).get('/api/admin/orders?status=paid')).expect(200);
    expect(paid.body.orders.map((o) => o.reference)).toEqual([first]);
    await as(request(app).get('/api/admin/orders?status=bogus')).expect(400);

    const paidId = paid.body.orders[0].id;
    const detail = await as(request(app).get(`/api/admin/orders/${paidId}`)).expect(200);
    expect(detail.body.order).toMatchObject({ phone: '08012345678', canMarkDelivered: true });

    const done = await as(request(app).post(`/api/admin/orders/${paidId}/deliver`)).expect(200);
    expect(done.body.order.status).toBe('delivered');
    expect(done.body.order.deliveredAt).not.toBeNull();
    // Can't deliver twice, and can't deliver an unpaid order.
    await as(request(app).post(`/api/admin/orders/${paidId}/deliver`)).expect(409);
    const pendingId = all.body.orders[0].id;
    await as(request(app).post(`/api/admin/orders/${pendingId}/deliver`)).expect(409);
  });
});
