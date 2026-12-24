# Collared

Online shirt store for Covenant University students. JavaScript monorepo:

- `client/`: React 18 + Vite + React Router, CSS Modules + `src/styles/tokens.css`
- `server/`: Node.js + Express, PostgreSQL via `pg` (parameterised queries only), `node-pg-migrate`, `zod`

## Local setup

1. Install Node.js 24 LTS (22.12+ also works) and PostgreSQL.
2. `npm install` (from the repo root)
3. Create a database, e.g. `createdb collared`.
4. Copy `server/.env.example` to `server/.env` and fill in every value
   (`TRANSFER_ACCOUNT_NUMBER` and `TRANSFER_ACCOUNT_NAME` are the account customers
   pay into; checkout is off until both are set).
5. Copy `client/.env.example` to `client/.env`.
6. `npm run migrate --workspace server`
7. `npm run seed --workspace server` (development only: one shirt per colour, sample prices)
8. `npm run create-admin --workspace server` to create the single admin account
   (asks for an email and a password of at least 12 characters).
9. `npm run dev:server` and `npm run dev:client` in two terminals.
10. Shop: http://localhost:5173 · Admin: http://localhost:5173/admin

The server refuses to start if any environment variable is missing or invalid.
`migrate` and `seed` only need `DATABASE_URL`.

## Checking the production build

`npm run build --workspace client` then `npm run preview --workspace client` serves the built
site with the same security headers (CSP) as production, from `client/vercel.json`.

## Tests

- Client: `npm test --workspace client`
- Server: create an empty database, run the migrations against it, then set
  `TEST_DATABASE_URL` and run `npm test --workspace server`. Tests wipe that
  database, so never point it at real data. Without it, database tests are skipped.

## Deploying

See [DEPLOY.md](DEPLOY.md): Vercel (client), Render (server), Neon (database),
payment setup (bank transfer or Paystack), and the pre-launch checklist.
