// Admin order queries. Parameterised queries only.
import { withTransaction } from '../db/pool.js';
import { assertTransition, canTransition } from '../domain/orderStatus.js';

export const PAGE_SIZE = 50;

export function toOrderRow(r) {
  return {
    id: r.id,
    reference: r.reference,
    status: r.status,
    customerName: r.customer_name,
    hostel: r.hostel,
    room: r.room,
    totalKobo: r.total_kobo,
    createdAt: r.created_at,
    paidAt: r.paid_at,
  };
}

/** How many orders need the owner to do something. */
export async function countWaiting(db) {
  const { rows } = await db.query(
    `SELECT count(*) FILTER (WHERE status = 'transfer_claimed')::int AS to_confirm,
            count(*) FILTER (WHERE status IN ('paid', 'sent'))::int AS to_deliver
       FROM orders WHERE status IN ('transfer_claimed', 'paid', 'sent')`,
  );
  return { toConfirm: rows[0].to_confirm, toDeliver: rows[0].to_deliver };
}

/** Payments to check first, then orders to deliver, then the rest. Newest first in each. */
export async function listOrders(db, { status, page }) {
  const { rows } = await db.query(
    `SELECT id, reference, status, customer_name, hostel, room, total_kobo, created_at, paid_at,
            count(*) OVER()::int AS total_count
       FROM orders
      WHERE ($1::text IS NULL OR status = $1)
      ORDER BY CASE WHEN status = 'transfer_claimed' THEN 0
                    WHEN status IN ('paid', 'sent') THEN 1 ELSE 2 END,
               created_at DESC, id DESC
      LIMIT $2 OFFSET $3`,
    [status ?? null, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  return {
    total: rows[0]?.total_count ?? 0,
    orders: rows.map(toOrderRow),
  };
}

export async function getOrderForAdmin(db, id) {
  const { rows } = await db.query(`SELECT * FROM orders WHERE id = $1`, [id]);
  const o = rows[0];
  if (!o) return null;
  const items = await db.query(
    `SELECT product_name, size, unit_price_kobo, quantity FROM order_items WHERE order_id = $1 ORDER BY id`,
    [id],
  );
  return {
    id: o.id,
    reference: o.reference,
    status: o.status,
    customerName: o.customer_name,
    phone: o.phone,
    contactApp: o.contact_app,
    contactHandle: o.contact_handle,
    email: o.email,
    hostel: o.hostel,
    room: o.room,
    subtotalKobo: o.subtotal_kobo,
    deliveryKobo: o.delivery_kobo,
    totalKobo: o.total_kobo,
    paystackTransactionId: o.paystack_transaction_id,
    createdAt: o.created_at,
    transferClaimedAt: o.transfer_claimed_at,
    paidAt: o.paid_at,
    sentAt: o.sent_at,
    deliveredAt: o.delivered_at,
    expiresAt: o.expires_at,
    canConfirmPayment: canTransition(o.status, 'paid'),
    canRejectPayment: o.status === 'transfer_claimed',
    canMarkSent: canTransition(o.status, 'sent'),
    canMarkDelivered: canTransition(o.status, 'delivered'),
    items: items.rows.map((i) => ({
      name: i.product_name,
      size: i.size,
      unitPriceKobo: i.unit_price_kobo,
      quantity: i.quantity,
    })),
  };
}

const STAMP = Object.freeze({ sent: 'sent_at', delivered: 'delivered_at' });

/**
 * Move a paid order on to 'sent' or 'delivered'. Returns its reference, or null if
 * the order is missing or can't make that step.
 */
export async function advanceOrder(pool, id, to) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT status, reference FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    if (!rows[0] || !canTransition(rows[0].status, to)) return null;
    assertTransition(rows[0].status, to);
    await client.query(
      `UPDATE orders SET status = $2, ${STAMP[to]} = now() WHERE id = $1 AND status = $3`,
      [id, to, rows[0].status],
    );
    return rows[0].reference;
  });
}
