import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { findAdminByEmail, createSession } from '../repos/admins.js';
import { requireSameOrigin, SESSION_COOKIE, sessionCookieOptions } from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254),
  password: z.string().min(1).max(200),
});

// Verified against when the email is unknown, so a wrong email takes as long as
// a wrong password and response times don't reveal which emails exist.
let dummyHash;
const getDummyHash = async () =>
  (dummyHash ??= await argon2.hash('not-a-real-password-just-timing', { type: argon2.argon2id }));

export function authRouter({ pool, clientOrigin, log }) {
  const router = Router();

  router.post('/login', requireSameOrigin(clientOrigin), async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    const fail = () =>
      res.status(401).json({ error: 'Email or password is wrong.', requestId: req.id });
    if (!parsed.success) return fail();

    const admin = await findAdminByEmail(pool, parsed.data.email);
    const ok = await argon2.verify(
      admin?.password_hash ?? (await getDummyHash()),
      parsed.data.password,
    );
    if (!admin || !ok) {
      log.warn(`[${req.id}] Failed admin login`);
      return fail();
    }

    const { token, csrfToken } = await createSession(pool, admin.id);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions);
    log.info(`[${req.id}] Admin logged in`);
    res.json({ email: admin.email, csrfToken });
  });

  return router;
}
