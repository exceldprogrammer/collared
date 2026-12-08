// Money is always stored as whole kobo (₦1 = 100 kobo). Never use floats for money.
export const DELIVERY_FEE_KOBO = 500 * 100; // flat ₦500 hostel delivery

export const SIZES = Object.freeze(['S', 'M', 'L', 'XL', 'XXL']);

export const ORDER_STATUSES = Object.freeze([
  'pending_payment',
  'paid',
  'delivered',
  'cancelled',
  'expired',
]);

export const MAX_QUANTITY_PER_LINE = 5;
export const PENDING_ORDER_TTL_MINUTES = 30;
