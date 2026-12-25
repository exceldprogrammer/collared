async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

export async function fetchProducts() {
  const data = await getJson('/api/products');
  return data.products;
}

export async function fetchProduct(slug) {
  const data = await getJson(`/api/products/${encodeURIComponent(slug)}`);
  return data ? data.product : null;
}

export async function fetchProductsByIds(ids) {
  if (ids.length === 0) return [];
  const data = await getJson(`/api/products/lookup?ids=${ids.join(',')}`);
  return data.products;
}

/** { hostels, paymentMethod: 'paystack' | 'transfer' } */
export async function fetchCheckoutConfig() {
  const res = await fetch('/api/config/hostels');
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

/** Returns { status, body } so the page can show field errors or stock problems. */
export async function createOrder(payload) {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

/** The customer pressed "I've transferred the money". Throws with a message to show. */
export async function reportTransfer(reference) {
  const res = await fetch(`/api/orders/${encodeURIComponent(reference)}/transferred`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  throw new Error(body.error ?? 'Something went wrong. Try again.');
}

/** Back from Paystack: asks our server to check the payment with Paystack now. */
export async function checkPayment(reference) {
  await fetch(`/api/orders/${encodeURIComponent(reference)}/check`, { method: 'POST' });
}

export async function fetchOrder(reference) {
  const res = await fetch(`/api/orders/${encodeURIComponent(reference)}`, { cache: 'no-store' });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()).order;
}
