import { env } from './config/env.js';
import { pool } from './db/index.js';
import { createApp } from './app.js';
import { createLogger } from './utils/logger.js';
import { createPaystackClient } from './services/paystack.js';
import { createCloudinaryStore } from './services/images.js';
import { createResendMailer } from './services/email.js';
import { createNotifier } from './services/notifications.js';
import { startExpiryJob } from './jobs/expireOrders.js';
import { deleteExpiredSessions } from './repos/admins.js';

const log = createLogger();

// Which Paystack mode is active (never the key itself).
if (env.paystackMode === 'LIVE') {
  log.warn('*** Paystack LIVE mode: real payments will be charged. ***');
} else {
  log.warn('Paystack TEST mode: no real money moves.');
}

const paystack = createPaystackClient(env.PAYSTACK_SECRET_KEY);
const images = createCloudinaryStore({
  cloudName: env.CLOUDINARY_CLOUD_NAME,
  apiKey: env.CLOUDINARY_API_KEY,
  apiSecret: env.CLOUDINARY_API_SECRET,
});
const mailer = createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM });
const notifier = createNotifier({ pool, mailer, ownerAddress: env.OWNER_EMAIL, log });

const app = createApp({
  pool,
  paystack,
  paystackSecret: env.PAYSTACK_SECRET_KEY,
  callbackUrl: env.PAYSTACK_CALLBACK_URL,
  clientOrigin: env.CLIENT_ORIGIN,
  images,
  notifier,
  log,
  trustProxy: env.TRUST_PROXY,
});

startExpiryJob({ pool, log });

// Tidy up expired admin sessions once an hour.
setInterval(() => deleteExpiredSessions(pool).catch(() => {}), 60 * 60 * 1000).unref();

app.listen(env.PORT, () => {
  log.info(`Server listening on port ${env.PORT} (${env.NODE_ENV})`);
});
