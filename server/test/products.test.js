// Integration tests against a real, disposable Postgres database.
// Set TEST_DATABASE_URL to an EMPTY, already-migrated test database to run them.
// Never point this at a database you care about: tests delete product rows.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { setup, resetDb } from './helpers.js';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('products API', () => {
  let pool;
  let app;
  let shirtId;

  beforeAll(async () => {
    ({ pool, app } = setup());
    await resetDb(pool);
    const { rows } = await pool.query(
      `INSERT INTO products (slug, name, description, price_kobo, is_new)
       VALUES ('test-shirt', 'Test Shirt', 'Desc', 850000, TRUE) RETURNING id`,
    );
    shirtId = rows[0].id;
    await pool.query(
      `INSERT INTO products (slug, name, price_kobo, is_active) VALUES ('hidden', 'Hidden', 100, FALSE)`,
    );
    await pool.query(
      `INSERT INTO product_sizes (product_id, size, stock, reserved, chest_cm, length_cm)
       VALUES ($1, 'M', 5, 2, 102, 72), ($1, 'L', 1, 1, 108, 74)`,
      [shirtId],
    );
  });

  afterAll(async () => {
    await resetDb(pool);
    await pool.end();
  });

  it('lists only active products', async () => {
    const res = await request(app).get('/api/products').expect(200);
    expect(res.body.products.map((p) => p.slug)).toEqual(['test-shirt']);
    expect(res.body.products[0].priceKobo).toBe(850000);
  });

  it('returns detail with all five sizes and available = stock - reserved', async () => {
    const res = await request(app).get('/api/products/test-shirt').expect(200);
    const bySize = Object.fromEntries(res.body.product.sizes.map((s) => [s.size, s]));
    expect(Object.keys(bySize)).toEqual(['S', 'M', 'L', 'XL', 'XXL']);
    expect(bySize.M).toMatchObject({ available: 3, chestCm: 102, lengthCm: 72 });
    expect(bySize.L.available).toBe(0);
    expect(bySize.S.available).toBe(0);
  });

  it('404s for inactive or unknown slugs, 400s for malformed ones', async () => {
    await request(app).get('/api/products/hidden').expect(404);
    await request(app).get('/api/products/nope').expect(404);
    await request(app).get('/api/products/Bad_Slug!').expect(400);
  });

  it('looks up products by id and rejects bad id lists', async () => {
    const res = await request(app).get(`/api/products/lookup?ids=${shirtId},999999`).expect(200);
    expect(res.body.products).toHaveLength(1);
    await request(app).get('/api/products/lookup?ids=abc').expect(400);
    await request(app).get('/api/products/lookup').expect(400);
  });

  it('returns generic JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/nothing').expect(404);
    expect(res.body.requestId).toBeTruthy();
  });
});
