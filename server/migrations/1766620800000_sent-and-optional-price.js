// Orders get a "sent" step between paid and delivered, and a shirt's price can be
// removed (NULL): it stays in the shop but cannot be bought until it has one again.

const STATUSES = [
  'pending_payment',
  'transfer_claimed',
  'paid',
  'delivered',
  'cancelled',
  'expired',
];
const list = (statuses) => statuses.map((s) => `'${s}'`).join(', ');

export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE products ALTER COLUMN price_kobo DROP NOT NULL;
    ALTER TABLE orders ADD COLUMN sent_at TIMESTAMPTZ;
    ALTER TABLE orders DROP CONSTRAINT orders_status_check;
    ALTER TABLE orders ADD CONSTRAINT orders_status_check
      CHECK (status IN (${list([...STATUSES, 'sent'])}));
    CREATE INDEX orders_phone_idx ON orders (phone);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP INDEX orders_phone_idx;
    UPDATE orders SET status = 'paid' WHERE status = 'sent';
    ALTER TABLE orders DROP CONSTRAINT orders_status_check;
    ALTER TABLE orders ADD CONSTRAINT orders_status_check
      CHECK (status IN (${list(STATUSES)}));
    ALTER TABLE orders DROP COLUMN sent_at;
    -- Shirts without a price can't be sold: hide them and give them a stand-in price.
    UPDATE products SET is_active = FALSE, price_kobo = 100 WHERE price_kobo IS NULL;
    ALTER TABLE products ALTER COLUMN price_kobo SET NOT NULL;
  `);
};
