// The one Content Security Policy for the whole site. The server sends it with
// every response, and client/vercel.json sends the same policy with the pages.
// It allows only: our own origin, Google Fonts, Cloudinary images and Paystack checkout.
export const CSP_DIRECTIVES = Object.freeze({
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  imgSrc: ["'self'", 'blob:', 'https://res.cloudinary.com'],
  connectSrc: ["'self'"],
  frameSrc: ['https://checkout.paystack.com'],
  formAction: ["'self'", 'https://checkout.paystack.com'],
  frameAncestors: ["'none'"],
  baseUri: ["'self'"],
  objectSrc: ["'none'"],
  upgradeInsecureRequests: [],
});

/** The same policy as a header string (used to generate client/vercel.json). */
export function cspHeaderValue() {
  return Object.entries(CSP_DIRECTIVES)
    .map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), ...v].join(' '))
    .join('; ');
}
