import pg from 'pg';

// pg returns BIGINT (int8) as a string by default; our kobo columns are INTEGER,
// so they already come back as JS numbers. Keep it that way: no floats for money.

export function createPool(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 10 });
  pool.on('error', (err) => {
    // An idle client errored (e.g. DB restarted). Log without connection details.
    console.error('Postgres pool error:', err.code ?? err.message);
  });
  return pool;
}

/**
 * Run `fn(client)` inside a transaction. Commits on success, rolls back on any error.
 * Always use parameterised queries ($1, $2...) inside, never string building.
 */
export async function withTransaction(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
