// Initial schema. Money columns are INTEGER kobo. CHECK constraints are the last
// line of defence: even buggy code cannot push stock below zero or store a bad status.

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE products (
      id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      slug         TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
      name         TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
      description  TEXT NOT NULL DEFAULT '',
      price_kobo   INTEGER NOT NULL CHECK (price_kobo > 0),
      is_new       BOOLEAN NOT NULL DEFAULT FALSE,
      is_active    BOOLEAN NOT NULL DEFAULT TRUE,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE product_images (
      id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      url         TEXT NOT NULL,
      public_id   TEXT NOT NULL,
      position    INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0)
    );
    CREATE INDEX product_images_product_idx ON product_images (product_id, position);

    -- stock    = units physically on hand
    -- reserved = units held by pending_payment orders (released after 30 min)
    -- available to buy = stock - reserved
    CREATE TABLE product_sizes (
      product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      size        TEXT NOT NULL CHECK (size IN ('S', 'M', 'L', 'XL', 'XXL')),
      stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      reserved    INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
      chest_cm    INTEGER CHECK (chest_cm > 0),
      length_cm   INTEGER CHECK (length_cm > 0),
      PRIMARY KEY (product_id, size),
      CHECK (reserved <= stock)
    );

    CREATE TABLE orders (
      id                       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      reference                TEXT NOT NULL UNIQUE,
      status                   TEXT NOT NULL DEFAULT 'pending_payment'
                               CHECK (status IN ('pending_payment', 'paid', 'delivered', 'cancelled', 'expired')),
      customer_name            TEXT NOT NULL,
      phone                    TEXT NOT NULL,
      email                    TEXT NOT NULL,
      hostel                   TEXT NOT NULL,
      room                     TEXT NOT NULL,
      subtotal_kobo            INTEGER NOT NULL CHECK (subtotal_kobo > 0),
      delivery_kobo            INTEGER NOT NULL CHECK (delivery_kobo >= 0),
      total_kobo               INTEGER NOT NULL CHECK (total_kobo = subtotal_kobo + delivery_kobo),
      paystack_transaction_id  TEXT,
      paid_at                  TIMESTAMPTZ,
      delivered_at             TIMESTAMPTZ,
      created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at               TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX orders_status_created_idx ON orders (status, created_at DESC);
    CREATE INDEX orders_pending_expiry_idx ON orders (expires_at) WHERE status = 'pending_payment';

    CREATE TABLE order_items (
      id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      order_id         INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id       INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
      product_name     TEXT NOT NULL,
      size             TEXT NOT NULL CHECK (size IN ('S', 'M', 'L', 'XL', 'XXL')),
      unit_price_kobo  INTEGER NOT NULL CHECK (unit_price_kobo > 0),
      quantity         INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 5)
    );
    CREATE INDEX order_items_order_idx ON order_items (order_id);

    CREATE TABLE processed_webhook_events (
      event_id     TEXT PRIMARY KEY,
      received_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE admins (
      id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      email          TEXT NOT NULL UNIQUE,
      password_hash  TEXT NOT NULL,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    -- id stores a SHA-256 hash of the session token, so a leaked sessions table
    -- cannot be replayed as cookies.
    CREATE TABLE sessions (
      id          TEXT PRIMARY KEY,
      admin_id    INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      csrf_token  TEXT NOT NULL,
      expires_at  TIMESTAMPTZ NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX sessions_expires_idx ON sessions (expires_at);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS sessions;
    DROP TABLE IF EXISTS admins;
    DROP TABLE IF EXISTS processed_webhook_events;
    DROP TABLE IF EXISTS order_items;
    DROP TABLE IF EXISTS orders;
    DROP TABLE IF EXISTS product_sizes;
    DROP TABLE IF EXISTS product_images;
    DROP TABLE IF EXISTS products;
  `);
};
