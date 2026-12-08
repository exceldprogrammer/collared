// Development-only seed: three clearly fake sample shirts. Safe to re-run
// (upserts by slug). Refuses to run in production.
import { dbEnv } from '../config/dbEnv.js';
import { createPool, withTransaction } from './pool.js';

if (dbEnv.NODE_ENV === 'production') {
  console.error('Refusing to seed sample data in production.');
  process.exit(1);
}

const SIZE_CHART = {
  S: { chest: 96, length: 70 },
  M: { chest: 102, length: 72 },
  L: { chest: 108, length: 74 },
  XL: { chest: 114, length: 76 },
  XXL: { chest: 120, length: 78 },
};

const shirts = [
  {
    slug: 'sample-shirt-1',
    name: 'Sample Shirt 1',
    description: 'Sample description for local development. Not a real product.',
    priceKobo: 8500_00,
    isNew: true,
    stock: { S: 5, M: 8, L: 6, XL: 3, XXL: 0 },
  },
  {
    slug: 'sample-shirt-2',
    name: 'Sample Shirt 2',
    description: 'Sample description for local development. Not a real product.',
    priceKobo: 7000_00,
    isNew: false,
    stock: { S: 2, M: 4, L: 4, XL: 2, XXL: 1 },
  },
  {
    slug: 'sample-shirt-3',
    name: 'Sample Shirt 3',
    description: 'Sample description for local development. Not a real product.',
    priceKobo: 9500_00,
    isNew: false,
    stock: { S: 0, M: 3, L: 5, XL: 5, XXL: 2 },
  },
];

const pool = createPool(dbEnv.DATABASE_URL);

try {
  await withTransaction(pool, async (client) => {
    for (const s of shirts) {
      const { rows } = await client.query(
        `INSERT INTO products (slug, name, description, price_kobo, is_new, is_active)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         ON CONFLICT (slug) DO UPDATE
           SET name = EXCLUDED.name, description = EXCLUDED.description,
               price_kobo = EXCLUDED.price_kobo, is_new = EXCLUDED.is_new,
               is_active = TRUE, updated_at = now()
         RETURNING id`,
        [s.slug, s.name, s.description, s.priceKobo, s.isNew],
      );
      const productId = rows[0].id;

      for (const [size, stock] of Object.entries(s.stock)) {
        await client.query(
          `INSERT INTO product_sizes (product_id, size, stock, reserved, chest_cm, length_cm)
           VALUES ($1, $2, $3, 0, $4, $5)
           ON CONFLICT (product_id, size) DO UPDATE
             SET stock = EXCLUDED.stock, reserved = 0,
                 chest_cm = EXCLUDED.chest_cm, length_cm = EXCLUDED.length_cm`,
          [productId, size, stock, SIZE_CHART[size].chest, SIZE_CHART[size].length],
        );
      }
    }
  });
  console.log(`Seeded ${shirts.length} sample shirts.`);
} finally {
  await pool.end();
}
