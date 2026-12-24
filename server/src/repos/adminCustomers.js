// Everyone who has placed an order. There are no customer accounts, so a customer
// is a phone number; their newest order supplies the name, email, hall and room.
import { toOrderRow } from './adminOrders.js';

const MAX_CUSTOMERS = 1000;
const PAID = `('paid', 'sent', 'delivered')`;

/** Newest first. Each id is the customer's newest order id, so no phone goes in a URL. */
export async function listCustomers(db) {
  const { rows } = await db.query(
    `SELECT * FROM (
       SELECT DISTINCT ON (phone)
              id, customer_name, phone, contact_app, contact_handle, email, hostel, room, created_at,
              count(*) OVER w::int AS orders,
              count(*) FILTER (WHERE status IN ${PAID}) OVER w::int AS paid_orders,
              COALESCE(sum(total_kobo) FILTER (WHERE status IN ${PAID}) OVER w, 0)::float8 AS paid_kobo
         FROM orders
       WINDOW w AS (PARTITION BY phone)
        ORDER BY phone, created_at DESC, id DESC
     ) c
     ORDER BY created_at DESC, id DESC
     LIMIT $1`,
    [MAX_CUSTOMERS],
  );
  return rows.map(toCustomer);
}

function toCustomer(r) {
  return {
    id: r.id,
    name: r.customer_name,
    phone: r.phone,
    contactApp: r.contact_app,
    contactHandle: r.contact_handle,
    email: r.email,
    hostel: r.hostel,
    room: r.room,
    lastOrderAt: r.created_at,
    orders: r.orders,
    paidOrders: r.paid_orders,
    paidKobo: r.paid_kobo,
  };
}

/** The customer who placed order `orderId`, with all their orders. Null if unknown. */
export async function getCustomer(db, orderId) {
  const { rows } = await db.query(
    `SELECT * FROM orders
      WHERE phone = (SELECT phone FROM orders WHERE id = $1)
      ORDER BY created_at DESC, id DESC`,
    [orderId],
  );
  if (!rows[0]) return null;
  const paid = rows.filter((o) => ['paid', 'sent', 'delivered'].includes(o.status));
  return {
    ...toCustomer({
      ...rows[0],
      orders: rows.length,
      paid_orders: paid.length,
      paid_kobo: paid.reduce((sum, o) => sum + o.total_kobo, 0),
    }),
    history: rows.map(toOrderRow),
  };
}
