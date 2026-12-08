// Runs node-pg-migrate with DATABASE_URL from server/.env.
// Usage: npm run migrate        (apply all pending)
//        npm run migrate:down   (roll back the last one: asks nothing, so be careful)
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { runner } from 'node-pg-migrate';
import { dbEnv } from '../src/config/dbEnv.js';

const direction = process.argv[2] === 'down' ? 'down' : 'up';

await runner({
  databaseUrl: dbEnv.DATABASE_URL,
  dir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations'),
  direction,
  count: direction === 'down' ? 1 : Infinity,
  migrationsTable: 'pgmigrations',
  log: (msg) => console.log(msg),
});
