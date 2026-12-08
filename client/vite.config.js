import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Production security headers live in vercel.json. `npm run preview` sends the
// same ones, so you can check the built site works under the real CSP locally.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const productionHeaders = Object.fromEntries(
  vercel.headers[0].headers.map(({ key, value }) => [key, value]),
);

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In development, forward API calls to the Express server.
    proxy: { '/api': 'http://localhost:4000' },
  },
  preview: {
    port: 4173,
    headers: productionHeaders,
    proxy: { '/api': 'http://localhost:4000' },
  },
});
