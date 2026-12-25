import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { CSP_DIRECTIVES } from '../config/csp.js';

export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: { useDefaults: false, directives: CSP_DIRECTIVES },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });
}

/**
 * CORS: only our own client origin may read API responses from a browser.
 * No wildcard. Other origins get no CORS headers, so the browser blocks them.
 * (In production the client calls the API through the same origin anyway.)
 */
export function cors(clientOrigin) {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && origin === clientOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
        res.setHeader('Access-Control-Max-Age', '600');
        return res.sendStatus(204);
      }
    } else if (req.method === 'OPTIONS') {
      return res.sendStatus(403);
    }
    next();
  };
}

const MINUTE = 60 * 1000;
const tooMany = (req, res) =>
  res.status(429).json({
    error: 'Too many requests. Please wait a few minutes and try again.',
    requestId: req.id,
  });

function limiter(windowMs, limit, extra = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooMany,
    ...extra,
  });
}

/** Per-IP limits. Pass enabled=false to turn them off (tests only). */
export function createRateLimits(enabled = true) {
  const off = (_req, _res, next) => next();
  if (!enabled)
    return {
      api: off,
      createOrder: off,
      claimTransfer: off,
      checkPayment: off,
      orderStatus: off,
      login: off,
    };
  return {
    api: limiter(5 * MINUTE, 300), // everything else under /api
    createOrder: limiter(15 * MINUTE, 10), // POST /api/orders
    claimTransfer: limiter(15 * MINUTE, 20), // "I've transferred the money"
    checkPayment: limiter(15 * MINUTE, 40), // back from Paystack: ask it about the payment
    orderStatus: limiter(5 * MINUTE, 120), // confirmation page polling
    login: limiter(15 * MINUTE, 5, { skipSuccessfulRequests: true }), // failed admin logins
  };
}
