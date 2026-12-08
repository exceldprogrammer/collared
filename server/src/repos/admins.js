// Admin accounts and sessions. Parameterised queries only.
import crypto from 'node:crypto';

export const SESSION_IDLE_HOURS = 8;

/** The cookie holds a random token; the database stores only its SHA-256 hash. */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function findAdminByEmail(db, email) {
  const { rows } = await db.query(`SELECT id, email, password_hash FROM admins WHERE email = $1`, [
    email,
  ]);
  return rows[0] ?? null;
}

export async function createSession(db, adminId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  await db.query(
    `INSERT INTO sessions (id, admin_id, csrf_token, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(hours => $4))`,
    [hashToken(token), adminId, csrfToken, SESSION_IDLE_HOURS],
  );
  return { token, csrfToken };
}

/**
 * Look up a live session and push its expiry 8 hours forward (sliding expiry:
 * it ends after 8 hours of INACTIVITY). Returns null if missing or expired.
 */
export async function touchSession(db, token) {
  const { rows } = await db.query(
    `UPDATE sessions s
        SET expires_at = now() + make_interval(hours => $2)
       FROM admins a
      WHERE s.id = $1 AND s.expires_at > now() AND a.id = s.admin_id
      RETURNING s.id, s.csrf_token, a.id AS admin_id, a.email`,
    [hashToken(token), SESSION_IDLE_HOURS],
  );
  return rows[0] ?? null;
}

export async function deleteSession(db, sessionId) {
  await db.query(`DELETE FROM sessions WHERE id = $1`, [sessionId]);
}

export async function deleteExpiredSessions(db) {
  await db.query(`DELETE FROM sessions WHERE expires_at <= now()`);
}
