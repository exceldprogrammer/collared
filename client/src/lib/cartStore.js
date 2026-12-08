// Pure cart helpers. The cart holds ONLY { productId, size, quantity }: never
// prices. Prices are always fetched fresh from the server for display, and the
// server recalculates everything at checkout.

export const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
export const MAX_PER_LINE = 5;
export const STORAGE_KEY = 'collared-cart';
/** Key used before the rename to Collared; read once so existing carts survive. */
export const LEGACY_STORAGE_KEY = 'toba-cart';

function isValidLine(l) {
  return (
    l !== null &&
    typeof l === 'object' &&
    Number.isInteger(l.productId) &&
    l.productId > 0 &&
    SIZES.includes(l.size) &&
    Number.isInteger(l.quantity) &&
    l.quantity >= 1 &&
    l.quantity <= MAX_PER_LINE
  );
}

/** Parse whatever is in localStorage; drop anything malformed. */
export function parseCart(raw) {
  let data;
  try {
    data = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out = [];
  for (const l of data.filter(isValidLine)) {
    const line = { productId: l.productId, size: l.size, quantity: l.quantity };
    const existing = out.find((o) => o.productId === line.productId && o.size === line.size);
    if (existing) existing.quantity = Math.min(MAX_PER_LINE, existing.quantity + line.quantity);
    else out.push(line);
  }
  return out;
}

/** Add one of a size. `available` is the current stock for that size. */
export function addOne(cart, productId, size, available) {
  const limit = Math.min(MAX_PER_LINE, available);
  const line = cart.find((l) => l.productId === productId && l.size === size);
  const current = line ? line.quantity : 0;
  if (current >= limit) return { cart, added: false };
  if (line) {
    return {
      cart: cart.map((l) => (l === line ? { ...l, quantity: l.quantity + 1 } : l)),
      added: true,
    };
  }
  return { cart: [...cart, { productId, size, quantity: 1 }], added: true };
}

export function setQuantity(cart, productId, size, quantity) {
  const q = Math.max(1, Math.min(MAX_PER_LINE, Math.floor(quantity)));
  return cart.map((l) =>
    l.productId === productId && l.size === size ? { ...l, quantity: q } : l,
  );
}

export function removeLine(cart, productId, size) {
  return cart.filter((l) => !(l.productId === productId && l.size === size));
}

export function totalQuantity(cart) {
  return cart.reduce((n, l) => n + l.quantity, 0);
}
