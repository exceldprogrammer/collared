import { expireStaleOrders } from '../repos/orders.js';

const EVERY_MS = 5 * 60 * 1000; // every 5 minutes

/** Releases stock held by orders unpaid for 30+ minutes. Returns a stop function. */
export function startExpiryJob({ pool, log }) {
  const run = async () => {
    try {
      const n = await expireStaleOrders(pool);
      if (n > 0) log.info(`Expired ${n} unpaid order(s) and released their stock`);
    } catch (err) {
      log.error('Order expiry job failed:', err.message);
    }
  };
  run();
  const timer = setInterval(run, EVERY_MS);
  return () => clearInterval(timer);
}
