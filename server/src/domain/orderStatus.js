// Allowed order status changes. Every status update in the code goes through
// assertTransition, and the SQL also checks the current status (WHERE status = ...)
// so two concurrent updates cannot both win.
//
//   pending_payment -> paid | cancelled | expired
//   paid            -> delivered
//   expired         -> paid   (only when a verified payment arrives late AND the
//                              stock can still be taken; see services/payments.js)
const ALLOWED = Object.freeze({
  pending_payment: ['paid', 'cancelled', 'expired'],
  paid: ['delivered'],
  expired: ['paid'],
  delivered: [],
  cancelled: [],
});

export function canTransition(from, to) {
  return (ALLOWED[from] ?? []).includes(to);
}

export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal order status change: ${from} -> ${to}`);
  }
}
