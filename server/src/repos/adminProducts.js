// Admin product management. Parameterised queries only.
import { withTransaction } from '../db/pool.js';
import { SIZES } from '../config/constants.js';

export class AdminProductError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const MAX_IMAGES = 8;

function toProduct(p, images, sizes) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    description: p.description,
    priceKobo: p.price_kobo,
    isNew: p.is_new,
    isActive: p.is_active,
    soldOut: p.sold_out,
    images: images.map((i) => ({ id: i.id, url: i.url, position: i.position })),
    sizes: SIZES.map((size) => {
      const r = sizes.find((s) => s.size === size);
      return {
        size,
        stock: r?.stock ?? 0,
        reserved: r?.reserved ?? 0,
        chestCm: r?.chest_cm ?? null,
        lengthCm: r?.length_cm ?? null,
      };
    }),
  };
}

export async function listAllProducts(db) {
  const { rows } = await db.query(
    `SELECT p.id, p.slug, p.name, p.price_kobo, p.is_new, p.is_active, p.sold_out,
            COALESCE(SUM(s.stock - s.reserved), 0)::int AS available,
            (SELECT i.url FROM product_images i WHERE i.product_id = p.id
              ORDER BY i.position, i.id LIMIT 1) AS image_url
       FROM products p LEFT JOIN product_sizes s ON s.product_id = p.id
      GROUP BY p.id
      ORDER BY p.created_at DESC, p.id DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    priceKobo: r.price_kobo,
    isNew: r.is_new,
    isActive: r.is_active,
    soldOut: r.sold_out,
    available: r.available,
    imageUrl: r.image_url,
  }));
}

export async function getProductForAdmin(db, id) {
  const { rows } = await db.query(`SELECT * FROM products WHERE id = $1`, [id]);
  if (!rows[0]) return null;
  const [images, sizes] = await Promise.all([
    db.query(
      `SELECT id, url, position FROM product_images WHERE product_id = $1 ORDER BY position, id`,
      [id],
    ),
    db.query(`SELECT * FROM product_sizes WHERE product_id = $1`, [id]),
  ]);
  return toProduct(rows[0], images.rows, sizes.rows);
}

function mapUniqueViolation(err) {
  if (err.code === '23505' && String(err.constraint).includes('slug')) {
    return new AdminProductError(409, 'That web address (slug) is already used by another shirt.');
  }
  return err;
}

async function writeSizes(client, productId, sizes) {
  for (const s of sizes) {
    // Lock the row so a checkout can't reserve stock while we change it.
    const { rows } = await client.query(
      `SELECT reserved FROM product_sizes WHERE product_id = $1 AND size = $2 FOR UPDATE`,
      [productId, s.size],
    );
    const reserved = rows[0]?.reserved ?? 0;
    if (s.stock < reserved) {
      throw new AdminProductError(
        409,
        `Size ${s.size}: stock can't go below ${reserved}, because unpaid orders are holding ${reserved}.`,
      );
    }
    await client.query(
      `INSERT INTO product_sizes (product_id, size, stock, reserved, chest_cm, length_cm)
       VALUES ($1, $2, $3, 0, $4, $5)
       ON CONFLICT (product_id, size) DO UPDATE
         SET stock = EXCLUDED.stock, chest_cm = EXCLUDED.chest_cm, length_cm = EXCLUDED.length_cm`,
      [productId, s.size, s.stock, s.chestCm, s.lengthCm],
    );
  }
}

export async function createProduct(pool, data) {
  try {
    return await withTransaction(pool, async (client) => {
      const { rows } = await client.query(
        `INSERT INTO products (slug, name, description, price_kobo, is_new, is_active)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [data.slug, data.name, data.description, data.priceKobo, data.isNew, data.isActive],
      );
      await writeSizes(client, rows[0].id, data.sizes);
      return rows[0].id;
    });
  } catch (err) {
    throw mapUniqueViolation(err);
  }
}

export async function updateProduct(pool, id, data) {
  try {
    return await withTransaction(pool, async (client) => {
      const { rowCount } = await client.query(
        `UPDATE products
            SET slug = $2, name = $3, description = $4, price_kobo = $5,
                is_new = $6, is_active = $7, updated_at = now()
          WHERE id = $1`,
        [id, data.slug, data.name, data.description, data.priceKobo, data.isNew, data.isActive],
      );
      if (rowCount === 0) throw new AdminProductError(404, 'Not found.');
      await writeSizes(client, id, data.sizes);
    });
  } catch (err) {
    throw mapUniqueViolation(err);
  }
}

/** Set a shirt's price, or remove it with null (shown in the shop, but can't be bought). */
export async function setPrice(db, id, priceKobo) {
  const { rowCount } = await db.query(
    `UPDATE products SET price_kobo = $2, updated_at = now() WHERE id = $1`,
    [id, priceKobo],
  );
  return rowCount > 0;
}

/** Mark a shirt sold out, or available again. Its stock numbers are not changed. */
export async function setSoldOut(db, id, soldOut) {
  const { rowCount } = await db.query(
    `UPDATE products SET sold_out = $2, updated_at = now() WHERE id = $1`,
    [id, soldOut],
  );
  return rowCount > 0;
}

/**
 * Remove a shirt. One that was never ordered is deleted for good. One that has
 * orders is hidden from the shop instead, so order history stays complete.
 * Returns { outcome: 'deleted' | 'hidden', publicIds } (photos to clean up).
 */
export async function removeProduct(pool, id) {
  return withTransaction(pool, async (client) => {
    // Lock the size rows first, like checkout does, so an order can't be placed
    // between the check below and the delete.
    await client.query(
      `SELECT 1 FROM product_sizes WHERE product_id = $1 ORDER BY size FOR UPDATE`,
      [id],
    );
    const { rows } = await client.query(
      `SELECT EXISTS (SELECT 1 FROM order_items WHERE product_id = $1) AS ordered
         FROM products WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw new AdminProductError(404, 'Not found.');
    if (rows[0].ordered) {
      await client.query(
        `UPDATE products SET is_active = FALSE, updated_at = now() WHERE id = $1`,
        [id],
      );
      return { outcome: 'hidden', publicIds: [] };
    }
    const images = await client.query(
      `DELETE FROM product_images WHERE product_id = $1 RETURNING public_id`,
      [id],
    );
    await client.query(`DELETE FROM products WHERE id = $1`, [id]);
    return { outcome: 'deleted', publicIds: images.rows.map((r) => r.public_id) };
  });
}

export async function countImages(db, productId) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM product_images WHERE product_id = $1`,
    [productId],
  );
  return rows[0].n;
}

export async function addImage(db, productId, { url, publicId }) {
  const { rows } = await db.query(
    `INSERT INTO product_images (product_id, url, public_id, position)
     VALUES ($1, $2, $3,
             (SELECT COALESCE(MAX(position) + 1, 0) FROM product_images WHERE product_id = $1))
     RETURNING id`,
    [productId, url, publicId],
  );
  return rows[0].id;
}

/** Swaps a photo for another, in the same place. Returns the old public_id, or null. */
export async function replaceImage(pool, productId, imageId, { url, publicId }) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT public_id FROM product_images WHERE id = $1 AND product_id = $2 FOR UPDATE`,
      [imageId, productId],
    );
    if (!rows[0]) return null;
    await client.query(`UPDATE product_images SET url = $2, public_id = $3 WHERE id = $1`, [
      imageId,
      url,
      publicId,
    ]);
    return rows[0].public_id;
  });
}

/** Deletes the row and returns its Cloudinary public_id (or null if not found). */
export async function deleteImage(db, productId, imageId) {
  const { rows } = await db.query(
    `DELETE FROM product_images WHERE id = $1 AND product_id = $2 RETURNING public_id`,
    [imageId, productId],
  );
  return rows[0]?.public_id ?? null;
}

/** imageIds must be exactly this product's images, in the new order. */
export async function reorderImages(pool, productId, imageIds) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT id FROM product_images WHERE product_id = $1 FOR UPDATE`,
      [productId],
    );
    const current = rows.map((r) => r.id).sort((a, b) => a - b);
    const given = [...imageIds].sort((a, b) => a - b);
    if (current.length !== given.length || current.some((v, i) => v !== given[i])) {
      throw new AdminProductError(400, 'Invalid request.');
    }
    for (const [position, id] of imageIds.entries()) {
      await client.query(`UPDATE product_images SET position = $2 WHERE id = $1`, [id, position]);
    }
  });
}
