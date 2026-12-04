import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore } from '../src/demo-store.mjs';
import { createApp } from '../src/app.mjs';
const H = { host: 'x.test', origin: 'http://x.test' };
test('one-tap demo sign-in: no password in the page data, a listed person signs in, an unlisted one is refused', async () => {
  const store = await createDemoStore(); const app = createApp(store);
  const mode = await app({ method: 'GET', path: '/api/mode', headers: H });
  assert.ok(!JSON.stringify(mode.body).includes('demoPassword') && !JSON.stringify(mode.body).includes('demo-password'));
  assert.ok(mode.body.demoAccounts.length >= 6);
  const ok = await app({ method: 'POST', path: '/api/demo-login', body: { email: 'driver1@example.test' }, headers: H });
  assert.equal(ok.status, 200); assert.equal(ok.body.user.email, 'driver1@example.test');
  assert.equal((await app({ method: 'POST', path: '/api/demo-login', body: { email: 'real.person@example.org' }, headers: H })).status, 404);
});
test('hosted (database) demo: off unless DEMO_LOGIN_ENABLED and DEMO_LOGIN_PASSWORD are set', async () => {
  const store = await createDemoStore(); store.backend = 'supabase'; delete store.demoPassword; const app = createApp(store);
  const saved = { ...process.env }; delete process.env.DEMO_LOGIN_ENABLED; delete process.env.DEMO_LOGIN_PASSWORD;
  try {
    assert.equal((await app({ method: 'GET', path: '/api/mode', headers: H })).body.demoAccounts, undefined);
    assert.equal((await app({ method: 'POST', path: '/api/demo-login', body: { email: 'driver1@example.test' }, headers: H })).status, 404);
  } finally { process.env = saved; }
});
