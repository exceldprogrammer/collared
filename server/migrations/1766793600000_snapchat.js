// Optional second way to reach a customer about their order.
export const up = (pgm) => {
  pgm.sql(
    `ALTER TABLE orders ADD COLUMN snapchat TEXT CHECK (char_length(snapchat) BETWEEN 3 AND 15);`,
  );
};

export const down = (pgm) => {
  pgm.sql(`ALTER TABLE orders DROP COLUMN snapchat;`);
};
