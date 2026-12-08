import crypto from 'node:crypto';
import { touchSession } from '../repos/admins.js';

export const SESSION_COOKIE = '__Host-collared_admin';

// __Host- prefix: the browser only accepts it with Secure, Path=/ and no Domain,
// so a sibling subdomain can never set or overwrite it.
export const sessionCookieOptions = Object.freeze({
  httpOnly: true, // JavaScript cannot read it
  secure: true, // HTTPS only (browsers also allow it on http://localhost)
  sameSite: 'strict', // never sent on requests started by another site
  path: '/',
});

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(req) {
  const origin = req.get('origin');
  if (origin) return origin;
  const referer = req.get('referer');
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF layer 1: state-changing requests must come from our own client origin.
 * A request with no Origin or Referer at all is rejected too.
 */
export function requireSameOrigin(clientOrigin) {
  return function requireSameOrigin(req, res, next) {
    if (SAFE_METHODS.has(req.method)) return next();
    if (originOf(req) !== clientOrigin) {
      return res.status(403).json({ error: 'Forbidden.', requestId: req.id });
    }
    next();
  };
}

function tokensMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * The ONE middleware every /api/admin/* route goes through.
 *  - a valid, unexpired session cookie (else 401)
 *  - for state-changing requests: same Origin (CSRF layer 1) AND an
 *    X-CSRF-Token header equal to this session's token (CSRF layer 2)
 */
export function requireAdmin({ pool, clientOrigin }) {
  const sameOrigin = requireSameOrigin(clientOrigin);

  return async function requireAdmin(req, res, next) {
    const token = req.cookies?.[SESSION_COOKIE];
    const session = typeof token === 'string' && token ? await touchSession(pool, token) : null;
    if (!session) {
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions);
      return res.status(401).json({ error: 'Please log in.', requestId: req.id });
    }

    if (!SAFE_METHODS.has(req.method)) {
      let originOk = false;
      sameOrigin(req, res, () => (originOk = true));
      if (!originOk) return; // 403 already sent
      if (!tokensMatch(req.get('x-csrf-token'), session.csrf_token)) {
        return res.status(403).json({ error: 'Forbidden.', requestId: req.id });
      }
    }

    req.admin = { id: session.admin_id, email: session.email };
    req.adminSession = { id: session.id, csrfToken: session.csrf_token };
    next();
  };
}
