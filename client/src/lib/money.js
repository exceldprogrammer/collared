// Prices arrive from the server as integer kobo. Format for display only.
export function formatNaira(kobo) {
  const naira = Math.round(kobo) / 100;
  return `₦${naira.toLocaleString('en-NG', {
    minimumFractionDigits: Number.isInteger(naira) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** A shirt's price, which the owner can leave empty. */
export const formatPrice = (kobo) => (kobo === null ? 'Price coming soon' : formatNaira(kobo));

export const DELIVERY_FEE_KOBO = 500 * 100; // display only; the server adds its own

export function shirtCount(n) {
  return `${n} ${n === 1 ? 'shirt' : 'shirts'}`;
}

/**
 * "8,500" or "8500.50" (naira, as typed by the admin) -> 850000 / 850050 kobo.
 * Parsed as text so no floating-point rounding can creep in. Returns null if invalid.
 */
export function parseNairaToKobo(input) {
  const s = String(input ?? '').replace(/[,\s₦]/g, '');
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** 850050 -> "8500.50", 850000 -> "8500" (for filling the admin price field). */
export function koboToNairaInput(kobo) {
  const naira = Math.floor(kobo / 100);
  const k = kobo % 100;
  return k === 0 ? String(naira) : `${naira}.${String(k).padStart(2, '0')}`;
}
