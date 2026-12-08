// One-time script to create THE admin account (there is no sign-up route).
// Usage: npm run create-admin            (creates it if none exists)
//        npm run create-admin -- --replace (replaces the existing admin and logs it out)
import readline from 'node:readline/promises';
import argon2 from 'argon2';
import { z } from 'zod';
import { dbEnv } from '../src/config/dbEnv.js';
import { createPool, withTransaction } from '../src/db/pool.js';

const MIN_PASSWORD = 12;

/** Read a line without echoing it to the terminal. */
function askHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) return reject(new Error('Run this in an interactive terminal.'));
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        stdout.write('\n');
        process.exit(130); // Ctrl+C
      } else if (ch === '\u007f' || ch === '\b') {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

const replace = process.argv.includes('--replace');
const pool = createPool(dbEnv.DATABASE_URL);

try {
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM admins');
  if (rows[0].n > 0 && !replace) {
    console.error('An admin already exists. To replace it, run: npm run create-admin -- --replace');
    process.exitCode = 1;
  } else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const emailInput = (await rl.question('Admin email: ')).trim().toLowerCase();
    rl.close();
    const email = z.email().safeParse(emailInput);
    if (!email.success) throw new Error('That is not a valid email address.');

    const password = await askHidden(`Password (at least ${MIN_PASSWORD} characters): `);
    if (password.length < MIN_PASSWORD) {
      throw new Error(`Password must be at least ${MIN_PASSWORD} characters.`);
    }
    if (password.length > 200) throw new Error('Password is too long (200 characters max).');
    const again = await askHidden('Repeat password: ');
    if (again !== password) throw new Error('Passwords do not match.');

    const hash = await argon2.hash(password, { type: argon2.argon2id });
    await withTransaction(pool, async (client) => {
      // Single admin: replacing deletes the old account and, via ON DELETE CASCADE, its sessions.
      await client.query('DELETE FROM admins');
      await client.query('INSERT INTO admins (email, password_hash) VALUES ($1, $2)', [
        email.data,
        hash,
      ]);
    });
    console.log(replace ? 'Admin replaced. Old sessions were logged out.' : 'Admin created.');
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
