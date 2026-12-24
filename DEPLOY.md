# Deploying Collared

This guide puts the store online with:

- **Vercel** for the client (the shop and admin pages)
- **Render** (or Railway) for the server (the API)
- **Neon** (or Supabase) for the PostgreSQL database
- **Paystack**, **Resend** and **Cloudinary** for payments, email and photos

Read it once fully before starting. Steps are in the order you should do them.

## Payments: bank transfer (default) or Paystack

The shop takes **bank transfers** by default (`PAYMENT_METHOD=transfer`). You do not
need a Paystack account. **Skip sections 2, 6, 7 and 8** and every Paystack item in
section 9, and leave out both `PAYSTACK_...` variables. On Render, set these instead:

| Variable                  | Value                                                           |
| ------------------------- | --------------------------------------------------------------- |
| `PAYMENT_METHOD`          | `transfer`                                                      |
| `TRANSFER_BANK_NAME`      | `OPay`                                                          |
| `TRANSFER_ACCOUNT_NUMBER` | the 10-digit account number customers pay into                  |
| `TRANSFER_ACCOUNT_NAME`   | the account name, exactly as customers see it in their bank app |

How it works:

1. The customer gives their bank account name, phone and email, then sees the
   account number and the exact amount. The shirts are held for 30 minutes.
2. They press "I've transferred the money". The shirts stay held, and you get an
   email with their details.
3. **Check the money is in your account.** Don't rely on a screenshot or an alert
   the customer shows you.
4. In admin, open the order and press **Confirm payment** (the customer gets a
   receipt) or **No money came** (the shirts go back on sale).

Test it on the live site with a ₦100 shirt: order it, transfer from another
account, check the email arrives at `OWNER_EMAIL`, then press **Confirm payment**.
Also start an order and don't press the button: after 30 to 35 minutes it should
show "Expired" in admin.

To use Paystack later, set `PAYMENT_METHOD=paystack` and follow the Paystack sections.

---

## How the pieces connect

```
Customer's browser
      │  https://your-shop.vercel.app        (pages)
      │  https://your-shop.vercel.app/api/…  (API, forwarded by Vercel)
      ▼
   Vercel ──────────────► Render server ──────► Neon Postgres
                              ▲    │
     Paystack webhook ────────┘    ├──► Paystack API (start / verify payments)
     (straight to Render)          ├──► Resend (emails)
                                   └──► Cloudinary (photos)
```

**Why the API goes through Vercel:** the admin login cookie is `SameSite=Strict`,
so the browser only sends it to the same site as the page. Vercel forwards every
`/api/...` request to Render (a "rewrite" in `client/vercel.json`). To the browser
the shop and the API are one site, so the cookie works and the API never has to
accept requests from other sites.

**Why the webhook goes straight to Render:** Paystack's server calls it, not a
browser, so there is no reason to route it through Vercel.

---

## 0. Before you start

1. **Check the hall list** in `server/src/config/hostels.js`. Checkout only accepts
   halls in this list.
2. **Put the code on GitHub** (Vercel and Render deploy from a repository):
   ```
   git init
   git add .
   git status
   ```
   In the `git status` output, check that **no `.env` file is listed**. Only
   `.env.example` files should appear. Then commit and push to a **private**
   GitHub repository.
3. Have these accounts ready: GitHub, Vercel, Render (or Railway), Neon (or
   Supabase), Paystack, Resend, Cloudinary.

Node version: the project pins **Node 24 LTS** in `.node-version`. (Node 20 stopped
getting security updates in April 2026.) Render and Vercel both read this file.

---

## 1. Database (Neon)

**Quick way:** create the Neon project, then run `npm run setup-online --workspace server` and
paste the connection string. It creates the tables, copies the shirts showing in your
own computer's shop, and creates the admin login. The steps below do the same by hand.

1. In Neon, create a project in the region closest to your Render region
   (for example **AWS Europe (Frankfurt)** with Render **Frankfurt**).
2. On the project dashboard, copy two connection strings:
   - **Direct connection** (host without `-pooler`): use this for migrations and
     `create-admin`.
   - **Pooled connection** (host contains `-pooler`): use this as the server's
     `DATABASE_URL`.

   Both must end with `?sslmode=require`.

3. From your computer, in the project folder, run the migrations against the
   **direct** string. In PowerShell:
   ```powershell
   $env:DATABASE_URL = "postgresql://...direct...?sslmode=require"
   npm run migrate --workspace server
   ```
4. Create the admin account (same terminal, same variable):
   ```powershell
   npm run create-admin --workspace server
   ```
   Use a long password (a password manager is ideal). There is no "forgot
   password": to change it, run `npm run create-admin --workspace server -- --replace`.
5. Clear the variable so you don't run anything else against production by mistake:
   ```powershell
   Remove-Item Env:DATABASE_URL
   ```

**Never run `npm run seed` against production.** It adds sample shirts with made-up prices and stock. (It
refuses when `NODE_ENV=production`, but that variable is not set on your own computer.)

**Supabase instead of Neon:** the same steps work. Use the "Session" connection
string for migrations and the "Transaction" pooler string for the server.

---

## 2. Paystack: get the keys

1. In the Paystack dashboard go to **Settings → API Keys & Webhooks**.
2. Copy the **Test Secret Key** (`sk_test_...`). Start with test mode; switching to
   live is step 8.
3. The **public key** is not needed anywhere: the shop sends customers to
   Paystack's own checkout page.

---

## 3. Resend and Cloudinary

**Resend (email):**

1. Add and verify your domain in Resend (add the DNS records it shows you). Until
   a domain is verified, Resend only delivers to your own address, so customers
   would not get receipts.
2. Create an API key with **sending access only**.
3. Pick a from address on that domain, for example `Collared <orders@yourdomain.com>`.

**Cloudinary (photos):** on the Cloudinary dashboard, copy the **Cloud name**,
**API key** and **API secret**.

---

## 4. Server (Render)

**Quick way:** choose **New → Blueprint** and pick the repository. Render reads
`render.yaml` and only asks for the values that are yours.

1. In Render: **New → Web Service**, then connect your GitHub repository.
2. Settings:

   | Setting           | Value                                              |
   | ----------------- | -------------------------------------------------- |
   | Root Directory    | _(leave empty: the repository root)_               |
   | Runtime           | Node                                               |
   | Build Command     | `npm ci`                                           |
   | Start Command     | `npm run start --workspace server`                 |
   | Health Check Path | `/api/health`                                      |
   | Region            | the same as your database                          |
   | Instance type     | **Starter (paid) recommended**, see the note below |

3. **Environment variables** (Render → your service → Environment). The
   server refuses to start if a required one is missing or malformed. For bank
   transfer, use the `TRANSFER_...` variables from the top of this guide instead
   of the two `PAYSTACK_...` ones.

   | Variable                | Value                                                                                                                             |
   | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
   | `NODE_ENV`              | `production`                                                                                                                      |
   | `PORT`                  | `10000` (Render's default; Render also sets it for you)                                                                           |
   | `DATABASE_URL`          | Neon **pooled** connection string                                                                                                 |
   | `CLIENT_ORIGIN`         | your shop's exact address, e.g. `https://collared.vercel.app` (no trailing slash). Fill in after step 5 if you don't know it yet. |
   | `PAYSTACK_SECRET_KEY`   | `sk_test_...` for now (see the note below)                                                                                        |
   | `PAYSTACK_CALLBACK_URL` | `https://<your shop address>/order`                                                                                               |
   | `RESEND_API_KEY`        | your Resend key                                                                                                                   |
   | `EMAIL_FROM`            | e.g. `Collared <orders@yourdomain.com>`                                                                                           |
   | `OWNER_EMAIL`           | where new-order emails go                                                                                                         |
   | `CLOUDINARY_CLOUD_NAME` | from Cloudinary                                                                                                                   |
   | `CLOUDINARY_API_KEY`    | from Cloudinary                                                                                                                   |
   | `CLOUDINARY_API_SECRET` | from Cloudinary                                                                                                                   |
   | `TRUST_PROXY`           | `2` (see the note below)                                                                                                          |

   > **Test key in production?** The server only accepts a `sk_live_` key when
   > `NODE_ENV=production`, and only a `sk_test_` key otherwise. So for your first
   > test deploy, set `NODE_ENV=development` together with the test key. Switch
   > both at once in step 8. In development mode nothing else changes: cookies
   > are still Secure and every security check stays on.

4. Deploy. In the Render logs you should see:
   ```
   WARN Paystack TEST mode: no real money moves.
   INFO Server listening on port 10000
   ```
5. Open `https://<your-service>.onrender.com/api/health`. It should show `{"ok":true}`.

**Why `TRUST_PROXY=2`:** browser requests pass through two proxies (Vercel, then
Render's load balancer) before reaching the app. The server needs to know this to
see each visitor's real IP address; otherwise all visitors share one rate limit.
Check it after launch with the rate-limit test in the checklist below. If everyone
gets "Too many requests" together, the number is too low; if one phone can make
unlimited failed logins, it's too high.

**Why a paid instance:** Render's free instances go to sleep after 15 minutes
without visitors. The first visitor then waits 30 to 60 seconds, and while asleep
the 5-minute job that releases stock from unpaid orders doesn't run. Paystack does
retry webhooks, so no payment is lost, but a paid instance avoids all this.
**Railway** is a fine alternative: same build and start commands and the same
variables. It doesn't sleep on its paid plan.

---

## 5. Client (Vercel)

1. **Point the API rewrite at your server.** In `client/vercel.json`, replace
   `YOUR-API-HOST` with your Render address, for example:
   ```json
   { "source": "/api/:path*", "destination": "https://collared-api.onrender.com/api/:path*" }
   ```
   Commit and push.
2. In Vercel: **Add New → Project**, then import the repository.
3. Settings:

   | Setting          | Value           |
   | ---------------- | --------------- |
   | Root Directory   | `client`        |
   | Framework Preset | Vite            |
   | Build Command    | `npm run build` |
   | Output Directory | `dist`          |

4. **Environment variables** (Vercel → Project → Settings → Environment Variables):

   | Variable               | Value                                                                     |
   | ---------------------- | ------------------------------------------------------------------------- |
   | `VITE_WHATSAPP_NUMBER` | the WhatsApp number in international format, no `+`, e.g. `2348012345678` |

   Nothing secret ever goes in Vercel: everything starting `VITE_` is visible in
   the browser. The Paystack secret key lives **only** on Render.

5. Deploy, and note your address (e.g. `https://collared.vercel.app`).
6. Back on Render, make sure `CLIENT_ORIGIN` and `PAYSTACK_CALLBACK_URL` use
   **exactly** this address, then redeploy the server.

**Custom domain:** if you add one (e.g. `shop.collared.ng`) in Vercel, update
`CLIENT_ORIGIN` and `PAYSTACK_CALLBACK_URL` on Render to match it exactly. Pick
`www` or no-`www` and redirect the other one in Vercel, because the admin login
checks the exact origin.

`client/vercel.json` also sends the security headers (Content-Security-Policy and
others) for every page. They are identical to the server's; a test fails if they
ever drift apart.

---

## 6. Paystack: webhook and callback URLs

In Paystack: **Settings → API Keys & Webhooks**.

| Field                 | Value                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| **Test Webhook URL**  | `https://<your-service>.onrender.com/api/paystack/webhook`                                                |
| **Test Callback URL** | `https://<your shop address>/order` (optional: the server sends a callback URL with every payment anyway) |

Use the **Render** address for the webhook, not the Vercel one.

How payment confirmation works:

1. The customer pays on Paystack's page.
2. Paystack calls the **webhook**. The server checks the signature, then asks
   Paystack's Verify endpoint whether the payment really succeeded for the exact
   amount. Only then is the order marked **paid** and the emails sent.
3. Paystack sends the customer back to `/order/<reference>`. That page only
   **reads** the status (every 3 seconds for up to a minute). It can never mark
   an order paid.

Optional extra layer: Paystack publishes the IP addresses its webhooks come from
(see "Webhooks" in Paystack's docs). The signature check is what actually protects
you, so this isn't required.

---

## 7. Test everything in test mode

Use Paystack's test cards (listed in Paystack's docs under "Test Payments").

- [ ] Shop loads at your Vercel address; both fonts show; product photos load.
- [ ] Add a photo to a shirt in `/admin`; it appears in the shop.
- [ ] Place an order with a test card. You land on the confirmation page and it
      switches to "Order confirmed" within a few seconds.
- [ ] Render logs show `Webhook for CLRD-...: paid`.
- [ ] Customer receipt email arrives (check spam), and the owner email arrives
      at `OWNER_EMAIL`.
- [ ] In `/admin` → Orders, the order is "Paid, to send". Mark it as sent, then delivered.
- [ ] Start an order, then close the Paystack page without paying. After about
      30 to 35 minutes the order shows "Expired" in admin and its stock is back.

---

## 8. Switch from test to live

1. In Paystack, complete **business activation** (Paystack asks for business and
   bank details before you can take real payments).
2. Copy the **Live Secret Key** (`sk_live_...`).
3. In Paystack **Settings → API Keys & Webhooks**, set the **Live Webhook URL** to
   the same `https://<your-service>.onrender.com/api/paystack/webhook`.
4. On Render, change **both together**:
   - `PAYSTACK_SECRET_KEY` = `sk_live_...`
   - `NODE_ENV` = `production`
5. Redeploy. The logs must now show:
   ```
   WARN *** Paystack LIVE mode: real payments will be charged. ***
   ```

Test orders made earlier stay in the database as history. They don't affect live
payments, because live payments use new references.

---

## 9. Pre-launch checklist

Do every item, in live mode, before telling customers about the shop.

**Real money**

- [ ] **Real ₦100 test purchase.** In admin, create a test shirt priced at
      **₦100** with stock 1 ("Show in shop" on). Buy it with your own card; the
      total will be **₦600** (₦100 + ₦500 delivery).
- [ ] The confirmation page shows "Order confirmed".
- [ ] Admin shows the order as **Paid, to send** with a Paystack transaction number.
- [ ] Paystack dashboard → Transactions shows the same reference (`CLRD-...`)
      and amount.
- [ ] **Refund it** in Paystack (Transactions → the payment → Refund). Paystack
      may keep its processing fee. The shop doesn't track refunds: the order
      stays "Paid, to send" in admin, so mark it delivered to clear it from your list.
- [ ] Untick "Show in shop" on the ₦100 shirt (or set its stock to 0).

**Emails**

- [ ] The customer receipt arrived, with the right items, total, hostel and room.
- [ ] The owner email arrived at `OWNER_EMAIL`.
- [ ] Neither landed in spam. (If they did, finish domain verification in Resend,
      including the DKIM and SPF records.)

**Admin**

- [ ] `https://<shop>/admin` asks you to log in; a wrong password is refused.
- [ ] After logging in you can edit a shirt, upload a photo and see orders.
- [ ] "Log out" works: going back to `/admin` asks you to log in again.
- [ ] `https://<shop>/api/admin/orders` opened in a private window shows
      `{"error":"Please log in."...}`.

**HTTPS and security**

- [ ] The shop address starts with `https://` and the browser shows the padlock.
      `http://` redirects to `https://`.
- [ ] In the browser's developer tools (Network tab → any page → Response
      headers) you can see `content-security-policy` and `strict-transport-security`.
- [ ] After logging into admin: Application tab → Cookies shows
      `__Host-collared_admin` with **HttpOnly**, **Secure** and **SameSite Strict** ticked.
- [ ] A fake webhook is rejected with status **401** (command just below this list).
- [ ] Rate limit: from one phone, 6 wrong admin passwords in a row; the 6th says
      "Too many requests". A different device on a different network can still
      log in. (This also confirms `TRUST_PROXY` is right.)
- [ ] The GitHub repository is **private** and contains no `.env` file.
- [ ] Render logs show masked phones (`080****5678`) and no keys.

Fake webhook test, in PowerShell 7 (in Windows PowerShell 5.1, drop
`-SkipHttpErrorCheck`; the error message then shows the 401):

```powershell
Invoke-WebRequest -Method Post -Uri "https://<your-service>.onrender.com/api/paystack/webhook" -Body '{"event":"charge.success"}' -ContentType "application/json" -Headers @{ "x-paystack-signature" = "fake" } -SkipHttpErrorCheck
```

**Content**

- [ ] Real hostel list in `server/src/config/hostels.js` (deployed).
- [ ] WhatsApp button opens a chat with the right number.
- [ ] Real shirts with photos, prices, stock and size charts. Sample shirts
      (if any) are hidden.
- [ ] The privacy page (`/privacy`) reads correctly for your business.

---

## Day-to-day

- **New orders:** you get an email when a customer says they have paid (bank
  transfer) or has paid (Paystack). For a transfer, check your account and press
  "Confirm payment" first. Then send the customer
  the ready-made message, and press "Delivered" once they have their shirts.
- **"ACTION NEEDED" email:** a payment arrived that couldn't be completed (it
  came after the 30-minute hold and the stock was gone, or the amount didn't
  match). Check the order in admin and in Paystack, then refund or restock and
  contact the customer.
- **Updating the shop:** push to GitHub; Render and Vercel redeploy automatically.
  If a change adds a migration, run `npm run migrate --workspace server` against
  the **direct** database string before or right after the deploy.
- **Backups:** Neon keeps a restore history (how far back depends on your plan).
  Check it is enabled.

## If a secret leaks

If any key or password is ever pasted somewhere public or committed to git:

1. **Rotate it immediately** at the provider (Paystack, Resend, Cloudinary, or a
   new Neon password).
2. Update it on Render and redeploy.
3. Deleting a commit is not enough: treat the old key as known to others.
4. For the admin password: `npm run create-admin --workspace server -- --replace`
   (this also logs out every existing admin session).
