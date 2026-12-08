// Loads server/.env into process.env if the file exists (Node's built-in loader,
// so no extra dependency). In production the host sets real env vars instead.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env');

try {
  process.loadEnvFile(envPath);
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}
