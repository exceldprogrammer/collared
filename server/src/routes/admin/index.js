import { Router } from 'express';
import { requireAdmin, SESSION_COOKIE, sessionCookieOptions } from '../../middleware/auth.js';
import { deleteSession } from '../../repos/admins.js';
import { adminProductsRouter } from './products.js';
import { adminOrdersRouter } from './orders.js';
import { adminEmailsRouter } from './emails.js';
import { adminCustomersRouter } from './customers.js';

/**
 * Everything under /api/admin. requireAdmin is registered FIRST, so every
 * route below it (including ones added later) needs a valid session, and
 * state-changing ones also need the same Origin and the CSRF token.
 * test/adminAuth.test.js fails if any admin route is reachable without it.
 */
export function adminRouter({ pool, images, clientOrigin, notifier, log, takesTransfers }) {
  const router = Router();
  router.use(requireAdmin({ pool, clientOrigin }));

  // Lets the admin page know it's logged in and get the CSRF token after a reload.
  router.get('/session', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ email: req.admin.email, csrfToken: req.adminSession.csrfToken });
  });

  router.post('/logout', async (req, res) => {
    await deleteSession(pool, req.adminSession.id);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
    res.json({ ok: true });
  });

  router.use('/products', adminProductsRouter({ pool, images, log }));
  router.use('/orders', adminOrdersRouter({ pool, notifier, log, takesTransfers }));
  router.use('/customers', adminCustomersRouter({ pool }));
  router.use('/emails', adminEmailsRouter({ notifier, log }));

  return router;
}
