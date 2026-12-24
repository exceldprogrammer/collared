// Public config from client/.env (bundled into the browser: never secrets).
const number = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
export const WHATSAPP_URL = number ? `https://wa.me/${number}` : null;

// How long delivery takes, counted from when the payment is confirmed.
// The emails say it too: keep DELIVERY_TIME in server/src/config/constants.js the same.
export const DELIVERY_TIME = '1 to 3 days';

// sessionStorage key: the order this browser just started paying for.
export const LAST_ORDER_KEY = 'collared-last-order';
