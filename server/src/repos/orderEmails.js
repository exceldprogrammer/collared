// Everything the paid-order emails need, in one read. Parameterised query only.
export async function getOrderForEmail(db, reference) {
  const { rows } = await db.query(
    `SELECT id, reference, customer_name, phone, contact_app, contact_handle, email, hostel, room,
            subtotal_kobo, delivery_kobo, total_kobo
       FROM orders WHERE reference = $1`,
    [reference],
  );
  const o = rows[0];
  if (!o) return null;
  const items = await db.query(
    `SELECT product_name, size, unit_price_kobo, quantity FROM order_items WHERE order_id = $1 ORDER BY id`,
    [o.id],
  );
  return {
    id: o.id,
    reference: o.reference,
    name: o.customer_name,
    phone: o.phone,
    contactApp: o.contact_app,
    contactHandle: o.contact_handle,
    email: o.email,
    hostel: o.hostel,
    room: o.room,
    subtotalKobo: o.subtotal_kobo,
    deliveryKobo: o.delivery_kobo,
    totalKobo: o.total_kobo,
    items: items.rows.map((i) => ({
      name: i.product_name,
      size: i.size,
      unitPriceKobo: i.unit_price_kobo,
      quantity: i.quantity,
    })),
  };
}
