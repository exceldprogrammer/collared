// Manual bank transfer (OPay): the customer presses "I've transferred the money",
// the order waits as transfer_claimed, and the owner confirms or rejects it.

const STATUSES = ['pending_payment', 'paid', 'delivered', 'cancelled', 'expired'];
const list = (statuses) => statuses.map((s) => `'${s}'`).join(', ');

export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders ADD COLUMN transfer_claimed_at TIMESTAMPTZ;
    ALTER TABLE orders DROP CONSTRAINT orders_status_check;
    ALTER TABLE orders ADD CONSTRAINT orders_status_check
      CHECK (status IN (${list([...STATUSES, 'transfer_claimed'])}));
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders DROP CONSTRAINT orders_status_check;
    ALTER TABLE orders ADD CONSTRAINT orders_status_check
      CHECK (status IN (${list(STATUSES)}));
    ALTER TABLE orders DROP COLUMN transfer_claimed_at;
  `);
};
