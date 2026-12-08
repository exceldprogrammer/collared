// Admin authentication, sessions and CSRF protection.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { TEST_DB, setup, resetDb, addAdmin, ADMIN, ORIGIN } from './helpers.js';

/** Walk the admin router and list every route as { method, path }. */
function adminRoutes(router, prefix = '/api/admin') {
  const out = [];
  for (const layer of router.stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        out.push({ method, path: prefix + (layer.route.path === '/' ? '' : layer.route.path) });
      }
    } else if (layer.handle?.stack) {
      out.push(...adminRoutes(layer.handle, prefix + (layer.rawPath ?? '')));
    }
  }
  return out;
}

const concrete = (path) => path.replace(/:[A-Za-z]+/g, '1');

describe('admin route table', () => {
  // Runs without a database: only inspects how the router is built.
  it('has requireAdmin as the very first layer, before every admin route', async () => {
    const { createApp } = await import('../src/app.js');
    const app = createApp({ pool: { query: async () => ({ rows: [] }) }, clientOrigin: ORIGIN });
    const router = app.locals.adminRouter;
    expect(router.stack[0].name).toBe('requireAdmin');
    expect(router.stack.filter((l) => l.name === 'requireAdmin')).toHaveLength(1);
    expect(adminRoutes(router).length).toBeGreaterThan(5);
  });
});

describe.skipIf(!TEST_DB)('admin auth', () => {
  let pool, app;

  beforeAll(() => {
    ({ pool, app } = setup());
  });
  beforeEach(async () => {
    await resetDb(pool);
    await addAdmin(pool);
  });
  afterAll(async () => {
    await resetDb(pool);
    await pool.end();
  });

  async function login() {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: ADMIN.email, password: ADMIN.password })
      .expect(200);
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('__Host-collared_admin='));
    return { cookie: cookie.split(';')[0], setCookie: cookie, csrf: res.body.csrfToken };
  }

  it('every admin route rejects requests without a session (walks the route table)', async () => {
    const routes = adminRoutes(app.locals.adminRouter);
    expect(routes.length).toBeGreaterThan(5);
    for (const { method, path } of routes) {
      const res = await request(app)[method](concrete(path)).set('Origin', ORIGIN);
      expect(res.status, `${method.toUpperCase()} ${path}`).toBe(401);
    }
  });

  it('logs in with the right password and sets a secure session cookie', async () => {
    const { setCookie, csrf } = await login();
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=Strict/i);
    expect(setCookie).toMatch(/Path=\//);
    expect(csrf).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    // The database stores a hash, never the token from the cookie.
    const { rows } = await pool.query('SELECT id FROM sessions');
    expect(setCookie).not.toContain(rows[0].id);
  });

  it('rejects a wrong password or unknown email with the same message', async () => {
    const a = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: ADMIN.email, password: 'wrong password!!' })
      .expect(401);
    const b = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'nobody@example.com', password: 'whatever pass' })
      .expect(401);
    expect(a.body.error).toBe(b.body.error);
    expect(a.headers['set-cookie']).toBeUndefined();
  });

  it('rejects a login from another origin', async () => {
    await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send(ADMIN)
      .expect(403);
    await request(app).post('/api/auth/login').send(ADMIN).expect(403); // no Origin at all
  });

  it('state-changing admin requests need both the same Origin and the CSRF token', async () => {
    const { cookie, csrf } = await login();
    const post = () => request(app).post('/api/admin/logout').set('Cookie', cookie);

    await post().set('Origin', ORIGIN).expect(403); // no token
    await post().set('Origin', ORIGIN).set('X-CSRF-Token', 'nope').expect(403); // wrong token
    await post().set('Origin', 'https://evil.example').set('X-CSRF-Token', csrf).expect(403);
    await post().set('X-CSRF-Token', csrf).expect(403); // no Origin
    // GET requests need only the session.
    const s = await request(app).get('/api/admin/session').set('Cookie', cookie).expect(200);
    expect(s.body).toEqual({ email: ADMIN.email, csrfToken: csrf });
    // Correct token + origin works, and logout ends the session.
    await post().set('Origin', ORIGIN).set('X-CSRF-Token', csrf).expect(200);
    await request(app).get('/api/admin/session').set('Cookie', cookie).expect(401);
  });

  it('expires a session after 8 hours without activity, and activity extends it', async () => {
    const { cookie } = await login();
    await pool.query(`UPDATE sessions SET expires_at = now() + interval '1 minute'`);
    await request(app).get('/api/admin/session').set('Cookie', cookie).expect(200);
    const { rows } = await pool.query(
      `SELECT expires_at > now() + interval '7 hours 59 minutes' AS slid FROM sessions`,
    );
    expect(rows[0].slid).toBe(true);

    await pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second'`);
    await request(app).get('/api/admin/session').set('Cookie', cookie).expect(401);
  });
});
