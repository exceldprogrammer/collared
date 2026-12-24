// Allowed order status changes. Every status update in the code goes through
// assertTransition, and the SQL also checks the current status (WHERE status = ...)
// so two concurrent updates cannot both win.
//
//   pending_payment  -> transfer_claimed | paid | cancelled | expired
//   transfer_claimed -> paid | cancelled   (the owner checks the bank account; never
//                                           expires, so its stock stays held)
//   paid             -> sent | delivered
//   sent             -> delivered
//   expired          -> paid | transfer_claimed   (only when money arrives late AND
//                                                  the stock can still be taken)
const ALLOWED = Object.freeze({
  pending_payment: ['transfer_claimed', 'paid', 'cancelled', 'expired'],
  transfer_claimed: ['paid', 'cancelled'],
  paid: ['sent', 'delivered'],
  sent: ['delivered'],
  expired: ['paid', 'transfer_claimed'],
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
