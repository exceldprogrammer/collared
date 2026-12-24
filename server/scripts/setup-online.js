// Sets up the online database in one go: creates the tables, copies the shirts now
// showing in this computer's shop (with prices, stock and picture links), and creates
// the admin login. Safe to run again: anything already online is left as it is.
// Orders and customers are never copied.
// Usage: npm run setup-online --workspace server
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

async function copyShirts(from, to) {
  const { rows: shirts } = await from.query('SELECT * FROM products WHERE is_active ORDER BY id');
  let copied = 0;
  for (const s of shirts) {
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
      if (!rows[0]) return; // already online
      for (const i of images.rows) {
        await client.query(
          `INSERT INTO product_images (product_id, url, public_id, position) VALUES ($1, $2, $3, $4)`,
          [rows[0].id, i.url, i.public_id, i.position],
        );
      }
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
  console.log(`Copied ${copied} of ${shirts.length} shirts (the rest were already online).`);
}

const pools = [];
try {
  const here = dbEnv.DATABASE_URL;
  if (!LOCAL_HOSTS.includes(new URL(here).hostname)) {
    throw new Error(
      'DATABASE_URL should be this computer’s database. Close and reopen the terminal.',
    );
  }
  const online = await askForUrl();
  if (online === here) throw new Error('That is this computer’s own database, not the online one.');

  console.log('\n1. Creating the tables');
  run('migrate.js', online);

  console.log('\n2. Copying your shirts');
  const [from, to] = [createPool(here), createPool(online)];
  pools.push(from, to);
  await copyShirts(from, to);

  console.log('\n3. Creating your admin login');
  const { rows } = await to.query('SELECT 1 FROM admins');
  if (rows[0]) console.log('There is one already.');
  else run('create-admin.js', online);

  console.log('\nDone. The online database is ready.');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await Promise.all(pools.map((p) => p.end()));
}
