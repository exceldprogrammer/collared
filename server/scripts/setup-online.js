// Sets up the online database in one go: creates the tables, copies the shirts now
// showing in this computer's shop (with prices, stock and picture links), and creates
// the admin login. Safe to run again: anything already online is left as it is.
// Orders and customers are never copied.
// Usage: npm run setup-online --workspace server
//        npm run setup-online --workspace server -- black-shirt white-shirt
//          (only these shirts: adds new ones, gives ones already online the name and
//          photos they have here, and hides ones that are hidden here; price and stock
//          online are not changed)
//        npm run setup-online --workspace server -- --tables-only
//          (after an update that changes the database: touches no shirts)
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { dbEnv } from '../src/config/dbEnv.js';
import { createPool, withTransaction } from '../src/db/pool.js';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Runs another script in this folder against the online database. */
function run(script, databaseUrl) {
  const file = fileURLToPath(new URL(script, import.meta.url));
  const { status } = spawnSync(process.execPath, [file], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  if (status !== 0) throw new Error('That step did not finish. Nothing after it was done.');
}

async function askForUrl() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Paste the Neon connection string, then press Enter:\n');
  rl.close();
  // Neon's page can copy it as: psql 'postgresql://...'
  const text = answer.match(/postgres(ql)?:\/\/[^\s'"]+/)?.[0];
  if (!text) throw new Error('That does not look like a connection string (postgresql://...).');
  // Creating tables needs Neon's direct address, not the shared "-pooler" one.
  return text.replace('-pooler.', '.');
}

/** This computer's shirts to copy: the named ones, or all that show in the shop. */
async function shirtsToCopy(from, slugs) {
  if (slugs.length === 0) {
    return (await from.query('SELECT * FROM products WHERE is_active ORDER BY id')).rows;
  }
  const { rows } = await from.query('SELECT * FROM products WHERE slug = ANY($1) ORDER BY id', [
    slugs,
  ]);
  const missing = slugs.filter((slug) => !rows.some((s) => s.slug === slug));
  if (missing.length > 0) throw new Error(`Not in this computer’s shop: ${missing.join(', ')}`);
  return rows;
}

async function addPhotos(client, productId, images) {
  for (const i of images) {
    await client.query(
      `INSERT INTO product_images (product_id, url, public_id, position) VALUES ($1, $2, $3, $4)`,
      [productId, i.url, i.public_id, i.position],
    );
  }
}

async function copyShirts(from, to, shirts, updatePhotos) {
  let copied = 0;
  let updated = 0;
  let hidden = 0;
  for (const s of shirts) {
    if (!s.is_active) {
      const { rowCount } = await to.query(
        `UPDATE products SET is_active = FALSE, updated_at = now() WHERE slug = $1 AND is_active`,
        [s.slug],
      );
      hidden += rowCount;
      continue;
    }
    const [images, sizes] = await Promise.all([
      from.query('SELECT * FROM product_images WHERE product_id = $1 ORDER BY id', [s.id]),
      from.query('SELECT * FROM product_sizes WHERE product_id = $1', [s.id]),
    ]);
    await withTransaction(to, async (client) => {
      const { rows } = await client.query(
        `INSERT INTO products (slug, name, description, price_kobo, is_new, is_active, sold_out, created_at)
         VALUES ($1, $2, $3, $4, $5, TRUE, $6, $7)
         ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [s.slug, s.name, s.description, s.price_kobo, s.is_new, s.sold_out, s.created_at],
      );
      if (!rows[0]) {
        // Already online: at most its name and photos change.
        if (!updatePhotos || images.rows.length === 0) return;
        const online = await client.query(
          'UPDATE products SET is_active = TRUE, name = $2, updated_at = now() WHERE slug = $1 RETURNING id',
          [s.slug, s.name],
        );
        await client.query('DELETE FROM product_images WHERE product_id = $1', [online.rows[0].id]);
        await addPhotos(client, online.rows[0].id, images.rows);
        updated += 1;
        return;
      }
      await addPhotos(client, rows[0].id, images.rows);
      for (const z of sizes.rows) {
        await client.query(
          `INSERT INTO product_sizes (product_id, size, stock, chest_cm, length_cm)
           VALUES ($1, $2, $3, $4, $5)`,
          [rows[0].id, z.size, z.stock, z.chest_cm, z.length_cm],
        );
      }
      copied += 1;
    });
  }
  console.log(
    updatePhotos
      ? `Added ${copied} new shirts, updated ${updated}, and hid ${hidden}.`
      : `Copied ${copied} of ${shirts.length} shirts (the rest were already online).`,
  );
}

const pools = [];
try {
  const here = dbEnv.DATABASE_URL;
  if (!LOCAL_HOSTS.includes(new URL(here).hostname)) {
    throw new Error(
      'DATABASE_URL should be this computer’s database. Close and reopen the terminal.',
    );
  }
  const from = createPool(here);
  pools.push(from);
  const tablesOnly = process.argv.includes('--tables-only');
  const slugs = process.argv.slice(2).filter((a) => a !== '--tables-only');
  const shirts = await shirtsToCopy(from, slugs);
  const online = await askForUrl();
  if (online === here) throw new Error('That is this computer’s own database, not the online one.');

  console.log('\n1. Creating the tables');
  run('migrate.js', online);

  if (!tablesOnly) {
    console.log('\n2. Copying your shirts');
    const to = createPool(online);
    pools.push(to);
    await copyShirts(from, to, shirts, slugs.length > 0);

    console.log('\n3. Creating your admin login');
    const { rows } = await to.query('SELECT 1 FROM admins');
    if (rows[0]) console.log('There is one already.');
    else run('create-admin.js', online);
  }

  console.log('\nDone. The online database is ready.');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await Promise.all(pools.map((p) => p.end()));
}
