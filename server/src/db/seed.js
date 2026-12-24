// Development-only seed: one shirt in each colour, with a sample price and stock.
// Safe to re-run: shirts that already exist are left exactly as they are.
// Refuses to run in production.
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

const COLOURS = [
  'Wine',
  'Black',
  'Pink Thick Stripe',
  'Pink Thin Stripe',
  'Pink',
  'Dark Blue',
  'Grey',
  'Blue Thick Stripe',
  'Blue Thin Stripe',
  'Blue',
  'White',
];

const shirts = COLOURS.map((colour) => ({
  slug: `${colour.toLowerCase().replaceAll(' ', '-')}-shirt`,
  name: `${colour} Shirt`,
  description: 'Long-sleeve shirt that buttons up the front.',
  priceKobo: 8500_00,
  stock: { S: 5, M: 5, L: 5, XL: 5, XXL: 5 },
}));

const pool = createPool(dbEnv.DATABASE_URL);

try {
  await withTransaction(pool, async (client) => {
    for (const s of shirts) {
      const { rows } = await client.query(
        `INSERT INTO products (slug, name, description, price_kobo, is_new, is_active)
         VALUES ($1, $2, $3, $4, FALSE, TRUE)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [s.slug, s.name, s.description, s.priceKobo],
      );
      if (!rows[0]) continue; // already there
      const productId = rows[0].id;

      for (const [size, stock] of Object.entries(s.stock)) {
        await client.query(
          `INSERT INTO product_sizes (product_id, size, stock, reserved, chest_cm, length_cm)
           VALUES ($1, $2, $3, 0, $4, $5)`,
          [productId, size, stock, SIZE_CHART[size].chest, SIZE_CHART[size].length],
        );
      }
    }
  });
  console.log(`Checked ${shirts.length} shirts (existing ones were left alone).`);
} finally {
  await pool.end();
}
