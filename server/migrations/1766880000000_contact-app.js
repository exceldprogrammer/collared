// Where the customer wants to be messaged about their order. WhatsApp uses their
// phone number; the others need a handle. The old snapchat column is kept but no
// longer written, so a server still running the previous version keeps working.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders
      ADD COLUMN contact_app TEXT NOT NULL DEFAULT 'whatsapp'
        CHECK (contact_app IN ('whatsapp', 'telegram', 'snapchat')),
      ADD COLUMN contact_handle TEXT CHECK (char_length(contact_handle) BETWEEN 3 AND 32);
    UPDATE orders SET contact_app = 'snapchat', contact_handle = snapchat WHERE snapchat IS NOT NULL;
    ALTER TABLE orders ADD CONSTRAINT orders_contact_has_handle
      CHECK (contact_app = 'whatsapp' OR contact_handle IS NOT NULL);
  `);
};

export const down = (pgm) => {
  pgm.sql(`ALTER TABLE orders DROP COLUMN contact_app, DROP COLUMN contact_handle;`);
};
