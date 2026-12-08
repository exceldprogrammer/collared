// Read-only product queries. Parameterised queries only.
import { SIZES } from '../config/constants.js';

const FIRST_IMAGE = `(SELECT i.url FROM product_images i
                      WHERE i.product_id = p.id ORDER BY i.position, i.id LIMIT 1)`;

// Always return all five sizes in S..XXL order; a missing row means 0 available.
function fillSizes(rows, withChart) {
  return SIZES.map((size) => {
    const row = rows.find((r) => r.size === size);
    const base = { size, available: row ? Math.max(0, row.stock - row.reserved) : 0 };
    if (!withChart) return base;
    return { ...base, chestCm: row?.chest_cm ?? null, lengthCm: row?.length_cm ?? null };
  });
}

// "New" shirts first, then newest first. The first one is the featured card on Home.
export async function listActiveProducts(db) {
  const { rows } = await db.query(
    `SELECT p.id, p.slug, p.name, p.price_kobo, p.is_new, ${FIRST_IMAGE} AS image_url
       FROM products p
      WHERE p.is_active
      ORDER BY p.is_new DESC, p.created_at DESC, p.id DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    priceKobo: r.price_kobo,
    isNew: r.is_new,
    imageUrl: r.image_url,
  }));
}

export async function getActiveProductBySlug(db, slug) {
  const { rows } = await db.query(
    `SELECT id, slug, name, description, price_kobo, is_new
       FROM products WHERE slug = $1 AND is_active`,
    [slug],
  );
  const p = rows[0];
  if (!p) return null;

  const [images, sizes] = await Promise.all([
    db.query(`SELECT url FROM product_images WHERE product_id = $1 ORDER BY position, id`, [p.id]),
    db.query(
      `SELECT size, stock, reserved, chest_cm, length_cm FROM product_sizes WHERE product_id = $1`,
      [p.id],
    ),
  ]);

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    priceKobo: p.price_kobo,
    isNew: p.is_new,
    images: images.rows.map((i) => ({ url: i.url })),
    sizes: fillSizes(sizes.rows, true),
  };
}

// Used by the cart page: current price, name, image and availability per size.
export async function getActiveProductsByIds(db, ids) {
  const { rows } = await db.query(
    `SELECT p.id, p.slug, p.name, p.price_kobo, ${FIRST_IMAGE} AS image_url
       FROM products p
      WHERE p.id = ANY($1::int[]) AND p.is_active`,
    [ids],
  );
  if (rows.length === 0) return [];

  const sizes = await db.query(
    `SELECT product_id, size, stock, reserved FROM product_sizes WHERE product_id = ANY($1::int[])`,
    [rows.map((r) => r.id)],
  );

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    priceKobo: r.price_kobo,
    imageUrl: r.image_url,
    sizes: fillSizes(
      sizes.rows.filter((s) => s.product_id === r.id),
      false,
    ),
  }));
}
