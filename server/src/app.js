import express from 'express';
import cookieParser from 'cookie-parser';
import { requestId } from './middleware/requestId.js';
import { accessLog } from './middleware/accessLog.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { securityHeaders, cors, createRateLimits } from './middleware/security.js';
import { productsRouter } from './routes/products.js';
import { ordersRouter } from './routes/orders.js';
import { webhookRouter } from './routes/webhook.js';
import { configRouter } from './routes/config.js';
import { authRouter } from './routes/auth.js';
import { adminRouter } from './routes/admin/index.js';
import { noopNotifier } from './services/notifications.js';

const silentLog = { info() {}, warn() {}, error() {} };

/**
 * Builds the Express app. Dependencies are passed in (not read from env) so
 * tests can supply a test database and fakes for Paystack, Cloudinary and email.
 */
export function createApp({
  pool,
  paystack,
  paystackSecret,
  callbackUrl,
  transferAccount, // set = pay by bank transfer; unset = pay with Paystack
  clientOrigin,
  images,
  notifier = noopNotifier,
  log = silentLog,
  rateLimits = true,
  trustProxy = 0,
}) {
  const app = express();
  app.disable('x-powered-by');
  // Behind a host's proxy (Render/Railway), trust it so req.ip is the real
  // visitor and rate limits apply per visitor, not to the proxy.
  app.set('trust proxy', trustProxy);

  const limits = createRateLimits(rateLimits);

  app.use(requestId);
  app.use(accessLog(log));
  app.use(securityHeaders());

  // Webhook first, with its own raw-body parser, BEFORE express.json, so the
  // signature is checked against the exact bytes Paystack sent. It is
  // server-to-server, so CORS and the per-visitor limits don't apply.
  if (!transferAccount) {
    app.use(
      '/api/paystack/webhook',
      webhookRouter({ pool, paystack, paystackSecret, notifier, log }),
    );
  }

  app.use('/api', cors(clientOrigin));
  app.use('/api', limits.api);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use('/api/products', productsRouter({ pool }));
  app.use(
    '/api/config',
    configRouter({ paymentMethod: transferAccount ? 'transfer' : 'paystack' }),
  );
  app.post('/api/orders', limits.createOrder);
  app.post('/api/orders/:reference/transferred', limits.claimTransfer);
  app.post('/api/orders/:reference/check', limits.checkPayment);
  app.get('/api/orders/:reference', limits.orderStatus);
  app.use(
    '/api/orders',
    ordersRouter({ pool, paystack, callbackUrl, transferAccount, notifier, log }),
  );
  app.post('/api/auth/login', limits.login);
  app.use('/api/auth', authRouter({ pool, clientOrigin, log }));

  const admin = adminRouter({
    pool,
    images,
    clientOrigin,
    notifier,
    log,
    takesTransfers: Boolean(transferAccount),
  });
  app.locals.adminRouter = admin; // exposed so a test can walk its route table
  app.use('/api/admin', admin);

  app.use('/api', notFound);
  app.use(errorHandler(log));
  return app;
}
