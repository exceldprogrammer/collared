// The owner can mark a shirt sold out without touching its stock numbers.
export const up = (pgm) => {
  pgm.sql(`ALTER TABLE products ADD COLUMN sold_out BOOLEAN NOT NULL DEFAULT FALSE;`);
};

export const down = (pgm) => {
  pgm.sql(`ALTER TABLE products DROP COLUMN sold_out;`);
};
