# Build prompt: Collared online store

Paste everything below the line into Claude Code, from the root of an empty project folder that also contains the `design/` folder from this kit.

---

You are building **Collared**, a small online shirt store for students at Covenant University, Ota, Nigeria. Customers browse shirts, pick a size, pay online with Paystack, and get their order delivered to their hostel room for a flat ₦500.

Two things matter most, in this order:

1. **Safety.** Real money and real customer details (names, phone numbers, emails, room numbers) pass through this app. Every rule in the "Security requirements" section is mandatory. Never trade one away for speed.
2. **Visual fidelity.** The storefront must look exactly like the reference designs in `design/`. Treat them as the source of truth for layout, spacing, colours, type, radii and copy.

Work in the phases below. At the end of each phase, stop, summarise what you built, list anything you could not do, and wait for me to say "continue". Do not skip ahead.

## 1. Stack

- **Monorepo** with two folders: `client/` and `server/`.
- **Client:** React 18 + Vite + TypeScript + React Router. Styling with **CSS Modules plus one `tokens.css` file** of CSS variables (no Tailwind, no UI kit), so styles can be copied from the reference HTML one to one.
- **Server:** Node.js 20 LTS + Express + TypeScript.
- **Database:** PostgreSQL. Use the `pg` driver with **parameterised queries only**, and a simple migration tool (`node-pg-migrate`). No ORM.
- **Payments:** Paystack (Nigeria, NGN only).
- **Validation:** `zod` on the server for every request body, query and param.
- **Email:** a transactional provider behind a small interface (start with Resend), so it can be swapped.
- **Images:** Cloudinary for product photos, uploaded from the admin page through the server.
- **Tests:** Vitest for the client, Vitest + Supertest for the server.

Pin exact dependency versions. Before adding any package that is not listed here, tell me what it is and why, and wait for approval.

## 2. The design: match it exactly

The folder `design/` contains four standalone HTML files. Open and read each one in full before writing any UI code:

| File | Screen | Route |
|---|---|---|
| `design/home.html` | Home | `/` |
| `design/product.html` | Product detail | `/shirts/:slug` |
| `design/cart.html` | Cart | `/cart` |
| `design/checkout.html` | Checkout | `/checkout` |

Rules:

- At a **390px wide viewport**, each page must match its reference file: same element order, sizes, paddings, gaps, font sizes, weights, line heights, colours, border widths and radii. Copy values from the inline styles; do not round, "improve" or substitute them.
- **Copy text exactly** as written in the designs, except placeholders in square brackets (`[Shirt name]`, `₦[PRICE]`, `₦[TOTAL]`, `₦[SUBTOTAL]`, `[Short description...]`), which become real data.
- The shirt **SVG silhouettes are stand-ins for product photos**. Replace them with the product's real images (`object-fit: cover` inside the same blush `#FFDCE8` boxes, same sizes and radii). Keep the SVG only as the fallback when a product has no image.
- Keep every accessibility detail in the designs: real `<button>`, `<a>`, `<label>`, `<input>` elements, `aria-label` on icon-only buttons, `aria-pressed` on the selected size, `aria-hidden` on decorative SVGs. Add visible keyboard focus styles (a 2px `#3D0F24` outline with 2px offset) to every interactive element.
- The fixed artboard heights in the designs (844px, 1620px) are mockup frames. In the real app, pages scroll naturally; bottom action bars on Product, Cart and Checkout are **sticky to the bottom of the viewport**.
- **Wider screens:** the designs are mobile only. Above 390px, centre the layout in a column with a max width of 480px on the same `#FFF6F9` page background. Do not invent a separate desktop design.
- **Motion:** none, except the browser's default and a simple state change when a size is selected. Respect `prefers-reduced-motion`.

### Design tokens (put these in `client/src/styles/tokens.css`)

```css
:root {
  --pink: #FF4F93;      /* hero, total bar, step numbers, badges */
  --wine: #3D0F24;      /* text, primary buttons, selected states */
  --paper: #FFF6F9;     /* page background */
  --blush: #FFDCE8;     /* image backgrounds, summary strips */
  --rule: #F0C9D7;      /* borders, dividers, input borders */
  --muted: #8A5269;     /* secondary text */
  --on-wine-muted: #F3C9D9; /* secondary text on wine backgrounds */
  --white: #FFFFFF;

  --font-display: 'Big Shoulders', sans-serif;      /* weights 800, 900 */
  --font-body: 'Familjen Grotesk', sans-serif;      /* weights 400, 500, 600, 700 */
}
```

Load both fonts from Google Fonts exactly as the reference files do. Never put white text on `--pink`; text on pink is always `--wine`.

### Screen behaviour

**Home (`/`)**
- Pink hero with the cart button (wine circle, live item count badge).
- "This week's shirts": the first product is the large featured card with the "New" pill if the product is marked new; the next two products show in the two-column grid. "See all" and "See all shirts" go to `/shirts`.
- `/shirts` lists every active product in the same two-column card style as the home grid.
- "How hostel delivery works" section and the WhatsApp footer button exactly as designed. The WhatsApp link opens `https://wa.me/<number>` with the number from an environment variable.

**Product (`/shirts/:slug`)**
- Main image area with back and cart buttons overlaid, and a "1 of N" counter. Tapping a thumbnail swaps the main image; swiping left and right on the main image also works.
- Size buttons S, M, L, XL, XXL. A size with zero stock is shown exactly like the XXL "sold out" style and is disabled.
- "Add to cart" is disabled until a size is chosen. The bottom bar shows the price and the chosen size.
- "Size guide" opens a simple sheet with a size chart table (chest and length per size, values from the database, editable in admin).

**Cart (`/cart`)**
- Rows exactly as designed, with quantity stepper and Remove. Quantity is limited to the available stock for that size, and to a maximum of 5 per line.
- Subtotal, the "Delivery to your hostel room ₦500" line, and the pink total bar.
- Empty cart: show "Your cart is empty" and a "See all shirts" button in the same style as the home page button.
- The cart lives in `localStorage` as `[{ productId, size, quantity }]` only. **Never store prices in the cart**; always display prices fetched from the server.

**Checkout (`/checkout`)**
- Fields: full name, phone number, email, hostel (select), room. Same helper text as the design.
- Hostel options come from a server config list (`server/src/config/hostels.ts`). Leave it with a clear `TODO` and two example entries; the owner will supply the real list.
- Validate on the client for a good experience, and again on the server for safety. Show errors under the field in `--wine` with a 1.5px `--wine` border on the input, in plain words (for example "Enter an 11-digit Nigerian phone number, like 08012345678").
- "Pay ₦X" sends the cart and details to the server, which creates the order and returns a Paystack checkout URL. The client redirects there.

**After payment**
- `/order/:reference`: a confirmation page in the same visual language (wine heading in Big Shoulders 900, a blush summary strip) showing order number, items, total, hostel and room, and "We'll call you on <phone> when we arrive."
- If payment is not yet confirmed, the page shows "Confirming your payment…" and polls the server every 3 seconds for up to 60 seconds, then shows "We haven't received your payment yet. If you were charged, message us on WhatsApp with this order number."

**Admin (`/admin`)**
- Not in the designs. Build it plainly with the same tokens and components: login page, products list, add/edit product (name, slug, description, price, "new" flag, active flag, images, stock per size, size chart), orders list (newest first, filter by status), order detail, and a "Mark as delivered" button.

## 3. Security requirements (mandatory)

**Money and orders**
1. **The server is the only source of truth for prices.** The client sends only product IDs, sizes and quantities. The server looks up current prices in the database and computes the subtotal, adds the ₦500 delivery fee (a server-side constant), and computes the total. Ignore any price or total sent by the client.
2. Store all money as **integers in kobo** (₦1 = 100 kobo). Never use floats for money.
3. Generate the Paystack **reference on the server** (random, unguessable, for example `CLRD-` plus 16 random hex chars from `crypto.randomBytes`).
4. An order is created with status `pending_payment`. It becomes `paid` **only** when both are true:
   - a Paystack webhook arrives whose `x-paystack-signature` header matches an HMAC-SHA512 of the **raw request body** using the secret key (compare with `crypto.timingSafeEqual`), and
   - the server calls Paystack's **Verify Transaction** endpoint for that reference and confirms `status === "success"`, currency `NGN`, and an amount **exactly equal** to the order total in kobo.
   The redirect back from Paystack (callback URL) must never mark an order as paid on its own; it only triggers a verify call.
5. Webhook handling must be **idempotent**: processing the same event twice changes nothing. Store processed Paystack event IDs or check the order's current status inside the same transaction.
6. **Stock:** when an order is created, reserve stock inside a database transaction with `SELECT ... FOR UPDATE` on the size rows, and reject the order if any line is out of stock. Release reserved stock if an order stays `pending_payment` for more than 30 minutes (a scheduled job every 5 minutes). Never let stock go below zero (add a `CHECK (stock >= 0)` constraint).
7. Order statuses: `pending_payment` → `paid` → `delivered`, plus `cancelled` and `expired`. Enforce allowed transitions on the server.

**Secrets and configuration**
8. All secrets come from environment variables and are validated with zod at server start; the server refuses to start if any is missing. Commit a `.env.example` with every variable name and no values.
9. `.gitignore` must include `.env`, `.env.*` (except `.env.example`), `node_modules`, build output and logs. Before each phase ends, check that no secret or key appears in tracked files.
10. The Paystack **secret key exists only on the server**. The client never needs it and must not contain it.
11. Paystack test keys for development, live keys only in production. Log a clear warning at start-up showing which mode is active (never the key itself).

**API and web hardening**
12. `helmet` with a Content Security Policy that allows only: self, Google Fonts, Cloudinary images, and Paystack checkout.
13. CORS limited to the client origin from an environment variable. No wildcard.
14. Rate limiting with `express-rate-limit`: stricter on `POST /api/orders` (10 per 15 minutes per IP), admin login (5 per 15 minutes per IP), and the order status polling endpoint.
15. Request body size limit of 100kb on JSON routes. Use `express.raw()` only on the webhook route, so the signature is checked against the exact raw body.
16. Validate and sanitise every input with zod: Nigerian phone numbers (`^0[789][01]\d{8}$`, also accept `+234` and normalise to `0...`), email, name (2 to 60 chars), room (1 to 10 chars, letters, digits, spaces, hyphen), hostel (must be in the config list), quantity (1 to 5), size (one of S, M, L, XL, XXL).
17. **No SQL string building, ever.** Parameterised queries only.
18. Errors returned to the client are generic ("Something went wrong. Try again.") with a request ID. Full details go to server logs only.
19. **Logs must not contain** full phone numbers, emails, room numbers, card data, Paystack secret keys or request bodies from checkout. Mask personal data (for example `080****5678`).
20. Order lookup for the confirmation page uses the unguessable reference only, and returns only what that page needs. No endpoint lists orders without admin authentication.

**Admin**
21. A single admin account, created by a one-time CLI script (`npm run create-admin`) that prompts for email and password. No sign-up route.
22. Passwords hashed with `argon2id`. Minimum 12 characters.
23. Sessions in an `httpOnly`, `Secure`, `SameSite=Strict` cookie backed by a sessions table in Postgres, expiring after 8 hours of inactivity. No JWTs in `localStorage`.
24. CSRF protection on every admin state-changing request (double-submit token or SameSite=Strict plus an `Origin` header check; implement both).
25. Every `/api/admin/*` route goes through one auth middleware. Write a test that walks the route table and fails if any admin route lacks it.
26. Image uploads: admin only, max 5MB, only JPEG, PNG or WebP, checked by file signature (magic bytes), not only the extension. Upload to Cloudinary from the server and store only the returned URL and public ID.

**Data**
27. Keep only the customer data needed to deliver: name, phone, email, hostel, room, items, totals. No accounts, no passwords, no card data (Paystack handles cards).
28. Add a short privacy notice page linked from the checkout ("We use your details only to deliver your order and send your receipt.").

## 4. Database schema (starting point)

Create migrations for:

- `products` (id, slug unique, name, description, price_kobo int > 0, is_new bool, is_active bool, created_at, updated_at)
- `product_images` (id, product_id, url, public_id, position)
- `product_sizes` (product_id, size, stock int check >= 0, reserved int check >= 0, chest_cm, length_cm; primary key product_id + size)
- `orders` (id, reference unique, status, customer_name, phone, email, hostel, room, subtotal_kobo, delivery_kobo, total_kobo, paystack_transaction_id, paid_at, delivered_at, created_at, expires_at)
- `order_items` (id, order_id, product_id, product_name, size, unit_price_kobo, quantity) storing the name and price at time of order
- `processed_webhook_events` (event_id unique, received_at)
- `admins` (id, email unique, password_hash, created_at)
- `sessions` (id, admin_id, csrf_token, expires_at, created_at)

Add a seed script with three sample shirts using the design's placeholder style (names like "Sample Shirt 1", clearly fake), for local development only.

## 5. Notifications

- Customer: an order confirmation email when the order becomes `paid`.
- Owner: an email to the owner's address (environment variable) for every paid order, including items, sizes, hostel, room and phone.
- Sending must never block or fail the payment flow. If an email fails, log it and continue.

## 6. Phases

1. **Setup:** repo structure, TypeScript, lint (ESLint + Prettier), env validation, `.env.example`, `.gitignore`, database connection, migrations, seed. Show me the folder tree.
2. **Storefront UI:** tokens, fonts, shared components (header bar, cart button, primary and outline buttons, size chips, quantity stepper, bottom action bar, product card), and the Home, Shirts, Product and Cart pages wired to a read-only products API. Then compare each page with its `design/` file at 390px and list any differences you see before saying the phase is done.
3. **Checkout and payments:** checkout form, order creation with stock reservation, Paystack initialise, webhook with signature check, verify call, idempotency, confirmation page with polling, expiry job.
4. **Admin:** create-admin script, login, sessions, CSRF, products CRUD with image upload, orders list and delivered status.
5. **Emails, hardening and tests:** notifications, rate limits, CSP, logging and masking, the admin-route auth test, plus tests for: price tampering is ignored, a bad webhook signature is rejected, a wrong amount does not mark paid, a duplicate webhook is a no-op, overselling is impossible under two simultaneous orders for the last item.
6. **Deployment guide:** a `DEPLOY.md` for Vercel (client) and Render or Railway (server) with Neon or Supabase Postgres: environment variables per service, how to set the Paystack webhook URL and callback URL, switching from test to live keys, and a pre-launch checklist (real ₦100 test purchase, refund it, check emails, check admin, check HTTPS).

## 7. Ground rules while you work

- Do not run destructive commands (dropping databases, deleting folders, force pushes) without asking me first.
- Never print, echo or commit secret values. If you need a key to test something, ask me to put it in `.env` myself.
- If something in this prompt conflicts with the designs or with good security practice, stop and ask instead of guessing.
- Keep code simple and readable; I am a student and need to maintain this. Add short comments where the security reasoning is not obvious (webhook verification, stock reservation, price calculation).
