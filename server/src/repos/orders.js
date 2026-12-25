// Order and stock queries. Parameterised queries only.
import crypto from 'node:crypto';
import { withTransaction } from '../db/pool.js';
import { DELIVERY_FEE_KOBO, PENDING_ORDER_TTL_MINUTES } from '../config/constants.js';
import { assertTransition, canTransition } from '../domain/orderStatus.js';

export class OrderError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'unavailable' | 'out_of_stock'
  }
}

/** Unguessable payment reference: CLRD- + 16 random hex chars (64 bits). */
export function newReference() {
  return `CLRD-${crypto.randomBytes(8).toString('hex')}`;
}

/**
 * Lock the size rows for these lines, in a fixed order (product, size) so two
 * orders locking the same rows can never deadlock. Other transactions that
 * touch these rows wait until we COMMIT, so stock is checked and changed as one step.
 */
async function lockSizeRows(client, lines) {
  const { rows } = await client.query(
    `SELECT product_id, size, stock, reserved
       FROM product_sizes
      WHERE (product_id, size) IN (SELECT * FROM unnest($1::int[], $2::text[]))
      ORDER BY product_id, size
        FOR UPDATE`,
    [lines.map((l) => l.productId), lines.map((l) => l.size)],
  );
  const find = (l) => rows.find((r) => r.product_id === l.productId && r.size === l.size);
  return { rows, find };
}

/**
 * Create a pending order and reserve its stock, all in one transaction.
 * PRICES: read here from the database. The client's request has no prices in it.
 */
export async function createPendingOrder(pool, { customer, items }) {
  return withTransaction(pool, async (client) => {
    const ids = [...new Set(items.map((l) => l.productId))];
    const { rows: products } = await client.query(
      `SELECT id, name, price_kobo, sold_out FROM products
        WHERE id = ANY($1::int[]) AND is_active AND price_kobo IS NOT NULL`,
      [ids],
    );
    if (products.length !== ids.length) {
      throw new OrderError('unavailable', 'Some shirts in your cart are no longer available.');
    }
    const productById = new Map(products.map((p) => [p.id, p]));

    const { find } = await lockSizeRows(client, items);
    for (const line of items) {
      const row = find(line);
      const { name, sold_out: soldOut } = productById.get(line.productId);
      const available = row && !soldOut ? row.stock - row.reserved : 0;
      if (available < line.quantity) {
        throw new OrderError(
          'out_of_stock',
          `Sorry, ${name} in size ${line.size} just sold out. Update your cart and try again.`,
        );
      }
    }

    for (const line of items) {
      await client.query(
        `UPDATE product_sizes SET reserved = reserved + $3 WHERE product_id = $1 AND size = $2`,
        [line.productId, line.size, line.quantity],
      );
    }

    // Integer kobo maths only. Delivery fee is a server constant.
    const subtotalKobo = items.reduce(
      (sum, l) => sum + productById.get(l.productId).price_kobo * l.quantity,
      0,
    );
    const totalKobo = subtotalKobo + DELIVERY_FEE_KOBO;
    const reference = newReference();

    const { rows } = await client.query(
      `INSERT INTO orders (reference, status, customer_name, phone, contact_app, contact_handle, email, hostel, room,
                           subtotal_kobo, delivery_kobo, total_kobo, expires_at)
       VALUES ($1, 'pending_payment', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
               now() + make_interval(mins => $12))
       RETURNING id`,
      [
        reference,
        customer.name,
        customer.phone,
        customer.contactApp,
        customer.contactHandle,
        customer.email,
        customer.hostel,
        customer.room,
        subtotalKobo,
        DELIVERY_FEE_KOBO,
        totalKobo,
        PENDING_ORDER_TTL_MINUTES,
      ],
    );
    const orderId = rows[0].id;

    for (const line of items) {
      const p = productById.get(line.productId);
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, size, unit_price_kobo, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, p.id, p.name, line.size, p.price_kobo, line.quantity],
      );
    }

    return { id: orderId, reference, totalKobo, email: customer.email };
  });
}

async function getItems(client, orderId) {
  const { rows } = await client.query(
    `SELECT product_id, product_name, size, unit_price_kobo, quantity
       FROM order_items WHERE order_id = $1 ORDER BY id`,
    [orderId],
  );
  return rows;
}

async function releaseReservation(client, items) {
  for (const it of items) {
    await client.query(
      `UPDATE product_sizes SET reserved = reserved - $3 WHERE product_id = $1 AND size = $2`,
      [it.product_id, it.size, it.quantity],
    );
  }
}

/** Move an unpaid order to cancelled/expired and give its reserved stock back. */
async function closeUnpaidOrder(client, orderId, newStatus, from = 'pending_payment') {
  assertTransition(from, newStatus);
  const { rowCount } = await client.query(
    `UPDATE orders SET status = $2 WHERE id = $1 AND status = $3`,
    [orderId, newStatus, from],
  );
  if (rowCount === 1) await releaseReservation(client, await getItems(client, orderId));
  return rowCount === 1;
}

/** Used when Paystack initialise fails right after the order was created. */
export async function cancelPendingOrder(pool, orderId) {
  return withTransaction(pool, (client) => closeUnpaidOrder(client, orderId, 'cancelled'));
}

/** True if every line of an order whose hold ran out could still be supplied. */
function stockStillFree(items, find) {
  return items.every((it) => {
    const row = find({ productId: it.product_id, size: it.size });
    return row && row.stock - row.reserved >= it.quantity;
  });
}

const lockItems = (client, items) =>
  lockSizeRows(
    client,
    items.map((i) => ({ productId: i.product_id, size: i.size })),
  );

/**
 * Turn an order's stock into sold stock. Reserved units are used up; an expired
 * order has none, so it takes free stock if there is still enough.
 * Returns false (changing nothing) if the stock is gone. Call with the order locked.
 */
async function sellStock(client, order) {
  const items = await getItems(client, order.id);
  const { find } = await lockItems(client, items);
  const held = order.status !== 'expired';
  if (!held && !stockStillFree(items, find)) return false;
  for (const it of items) {
    await client.query(
      `UPDATE product_sizes SET stock = stock - $3, reserved = reserved - $4
        WHERE product_id = $1 AND size = $2`,
      [it.product_id, it.size, it.quantity, held ? it.quantity : 0],
    );
  }
  return true;
}

/**
 * The customer says they have sent the bank transfer. This does NOT mark the
 * order paid: only the owner can, after checking the account. The stock stays
 * held until then. Safe to call twice.
 * Returns 'claimed' | 'already' | 'stock_gone' | 'closed' | null (no such order).
 */
export async function claimTransfer(pool, reference) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT id, status, transfer_claimed_at FROM orders WHERE reference = $1 FOR UPDATE`,
      [reference],
    );
    const order = rows[0];
    if (!order) return null;
    if (order.transfer_claimed_at || ['paid', 'sent', 'delivered'].includes(order.status))
      return 'already';
    if (!canTransition(order.status, 'transfer_claimed')) return 'closed';

    if (order.status === 'expired') {
      // They paid after the hold ran out: hold the stock again if it is still free.
      const items = await getItems(client, order.id);
      const { find } = await lockItems(client, items);
      if (!stockStillFree(items, find)) {
        await client.query(`UPDATE orders SET transfer_claimed_at = now() WHERE id = $1`, [
          order.id,
        ]);
        return 'stock_gone';
      }
      for (const it of items) {
        await client.query(
          `UPDATE product_sizes SET reserved = reserved + $3 WHERE product_id = $1 AND size = $2`,
          [it.product_id, it.size, it.quantity],
        );
      }
    }
    await client.query(
      `UPDATE orders SET status = 'transfer_claimed', transfer_claimed_at = now() WHERE id = $1`,
      [order.id],
    );
    return 'claimed';
  });
}

/**
 * The owner has seen the money in the bank account.
 * Returns { result: 'paid' | 'stock_gone' | 'not_allowed', reference }.
 */
export async function confirmTransfer(pool, id, { takesTransfers = true } = {}) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT id, reference, status, transfer_claimed_at FROM orders WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const order = rows[0];
    if (!order || !canTransition(order.status, 'paid')) return { result: 'not_allowed' };
    // Paystack confirms its own payments; only a reported transfer is confirmed by hand.
    if (!takesTransfers && !order.transfer_claimed_at) return { result: 'not_allowed' };
    if (!(await sellStock(client, order))) return { result: 'stock_gone' };
    await client.query(`UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1`, [id]);
    return { result: 'paid', reference: order.reference };
  });
}

/** The money never arrived: cancel the order and put its shirts back on sale. */
export async function rejectTransfer(pool, id) {
  return withTransaction(pool, (client) =>
    closeUnpaidOrder(client, id, 'cancelled', 'transfer_claimed'),
  );
}

/**
 * Expire orders left in pending_payment past expires_at, releasing their stock.
 * SKIP LOCKED: an order currently being marked paid by a webhook is left alone.
 */
export async function expireStaleOrders(pool) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT id FROM orders
        WHERE status = 'pending_payment' AND expires_at < now()
        ORDER BY id
          FOR UPDATE SKIP LOCKED`,
    );
    for (const r of rows) await closeUnpaidOrder(client, r.id, 'expired');
    return rows.length;
  });
}

/**
 * Record a verified payment. Runs in ONE transaction with the order row locked,
 * so a duplicate webhook or the expiry job cannot interfere.
 *
 * `payment` is what Paystack's Verify endpoint returned (already checked for
 * status "success", currency NGN and a matching reference by the caller).
 */
export async function applyVerifiedPayment(pool, { reference, eventId, payment, log }) {
  return withTransaction(pool, async (client) => {
    // Idempotency: each Paystack event is processed once. A replay inserts
    // nothing and we stop here without touching the order.
    if (eventId) {
      const ins = await client.query(
        `INSERT INTO processed_webhook_events (event_id) VALUES ($1)
         ON CONFLICT (event_id) DO NOTHING RETURNING event_id`,
        [eventId],
      );
      if (ins.rowCount === 0) return 'duplicate_event';
    }

    const { rows } = await client.query(
      `SELECT id, status, total_kobo FROM orders WHERE reference = $1 FOR UPDATE`,
      [reference],
    );
    const order = rows[0];
    if (!order) return 'unknown_order';

    // The amount paid must be EXACTLY the total we calculated, in kobo.
    if (payment.amount !== order.total_kobo) {
      log.warn(
        `Amount mismatch for ${reference}: paid ${payment.amount}, expected ${order.total_kobo}`,
      );
      return 'amount_mismatch';
    }

    if (['paid', 'sent', 'delivered'].includes(order.status)) return 'already_paid';

    if (!canTransition(order.status, 'paid')) {
      log.error(`NEEDS ATTENTION: ${reference} was paid while ${order.status}. Refund it.`);
      return 'needs_attention';
    }
    if (!(await sellStock(client, order))) {
      log.error(
        `NEEDS ATTENTION: ${reference} was paid after expiry but stock is gone. Refund or restock.`,
      );
      return 'needs_attention';
    }

    assertTransition(order.status, 'paid');
    await client.query(
      `UPDATE orders SET status = 'paid', paid_at = now(), paystack_transaction_id = $2
        WHERE id = $1 AND status = $3`,
      [order.id, String(payment.id), order.status],
    );
    return 'paid';
  });
}

/** Only what the confirmation page needs. Looked up by the unguessable reference. */
export async function getOrderForConfirmation(pool, reference) {
  const { rows } = await pool.query(
    `SELECT id, reference, status, phone, contact_app, hostel, room, subtotal_kobo,
            delivery_kobo, total_kobo, transfer_claimed_at
       FROM orders WHERE reference = $1`,
    [reference],
  );
  const o = rows[0];
  if (!o) return null;
  const items = await getItems(pool, o.id);
  return {
    reference: o.reference,
    status: o.status,
    transferClaimed: o.transfer_claimed_at !== null,
    phone: o.phone,
    contactApp: o.contact_app,
    hostel: o.hostel,
    room: o.room,
    subtotalKobo: o.subtotal_kobo,
    deliveryKobo: o.delivery_kobo,
    totalKobo: o.total_kobo,
    items: items.map((i) => ({
      name: i.product_name,
      size: i.size,
      quantity: i.quantity,
      unitPriceKobo: i.unit_price_kobo,
    })),
  };
}
