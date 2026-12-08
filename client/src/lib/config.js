// Public config from client/.env (bundled into the browser: never secrets).
const number = (import.meta.env.VITE_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');
export const WHATSAPP_URL = number ? `https://wa.me/${number}` : null;

// sessionStorage key: the order this browser just started paying for.
export const LAST_ORDER_KEY = 'collared-last-order';
