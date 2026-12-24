// Admin API calls. The session lives in an httpOnly cookie the browser sends
// automatically; this module only holds the CSRF token (in memory, never in
// localStorage) and adds it to every state-changing request.

let csrfToken = null;
export const setCsrfToken = (t) => (csrfToken = t);

export class AuthError extends Error {}
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(method, path, body) {
  const isForm = body instanceof FormData;
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken ?? '';
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const res = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new AuthError(data.error ?? 'Please log in.');
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status);
  return data;
}

export async function login(email, password) {
  const data = await call('POST', '/api/auth/login', { email, password });
  setCsrfToken(data.csrfToken);
  return data;
}

export async function getSession() {
  const data = await call('GET', '/api/admin/session');
  setCsrfToken(data.csrfToken);
  return data;
}

export async function logout() {
  await call('POST', '/api/admin/logout');
  setCsrfToken(null);
}

export const listProducts = () => call('GET', '/api/admin/products').then((d) => d.products);
export const getProduct = (id) => call('GET', `/api/admin/products/${id}`).then((d) => d.product);
export const createProduct = (p) => call('POST', '/api/admin/products', p).then((d) => d.product);
export const updateProduct = (id, p) =>
  call('PUT', `/api/admin/products/${id}`, p).then((d) => d.product);

/** priceKobo null removes the price: the shirt stays in the shop but can't be bought. */
export const setPrice = (id, priceKobo) =>
  call('PUT', `/api/admin/products/${id}/price`, { priceKobo });

/** Mark a shirt sold out (true) or available again (false). */
export const setSoldOut = (id, soldOut) =>
  call('PUT', `/api/admin/products/${id}/sold-out`, { soldOut });

/** Resolves to 'deleted', or 'hidden' when the shirt has orders and must be kept. */
export const removeProduct = (id) =>
  call('DELETE', `/api/admin/products/${id}`).then((d) => d.outcome);

export function uploadImage(id, file) {
  const form = new FormData();
  form.append('image', file);
  return call('POST', `/api/admin/products/${id}/images`, form).then((d) => d.product);
}

/** Put an edited or different picture in the place of an existing photo. */
export function replaceImage(id, imageId, file) {
  const form = new FormData();
  form.append('image', file);
  return call('PUT', `/api/admin/products/${id}/images/${imageId}`, form).then((d) => d.product);
}
export const deleteImage = (id, imageId) =>
  call('DELETE', `/api/admin/products/${id}/images/${imageId}`).then((d) => d.product);
export const reorderImages = (id, imageIds) =>
  call('PUT', `/api/admin/products/${id}/images/order`, { imageIds }).then((d) => d.product);

export function listOrders({ status, page }) {
  const q = new URLSearchParams({ page: String(page) });
  if (status) q.set('status', status);
  return call('GET', `/api/admin/orders?${q}`);
}
export const sendTestEmail = () => call('POST', '/api/admin/emails/test');
export const countWaiting = () => call('GET', '/api/admin/orders/waiting');
export const getOrder = (id) => call('GET', `/api/admin/orders/${id}`).then((d) => d.order);
export const confirmPayment = (id) =>
  call('POST', `/api/admin/orders/${id}/confirm-payment`).then((d) => d.order);
export const rejectPayment = (id) =>
  call('POST', `/api/admin/orders/${id}/reject-payment`).then((d) => d.order);
export const markDelivered = (id) =>
  call('POST', `/api/admin/orders/${id}/deliver`).then((d) => d.order);

export const listCustomers = () => call('GET', '/api/admin/customers').then((d) => d.customers);
export const getCustomer = (id) =>
  call('GET', `/api/admin/customers/${id}`).then((d) => d.customer);
