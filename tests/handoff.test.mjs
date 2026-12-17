// Hand-off notices (rule W2, docs/WORKFLOW-MAP.md): when the next step belongs to a role, everyone in that role is told,
// never the person who acted, and nothing is told when NOTIFY=off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore, DEMO_PASSWORD } from '../src/demo-store.mjs';
import { createApp } from '../src/app.mjs';
import { loadSettings } from '../src/settings.mjs';

const setup = async (env = {}) => {
  const store = await createDemoStore(); const app = createApp(store, { settings: loadSettings(env) });
  const as = async (email) => { let cookie = ''; const call = async (method, path, body, query) => { const r = await app({ method, path, query, body, headers: { host: 'x.test', origin: 'http://x.test', cookie } }); if (r.setCookie) cookie = r.setCookie.split(';')[0]; return r; }; await call('POST', '/api/login', { email, password: DEMO_PASSWORD }); return call; };
  return { store, as };
};
const trip = { pickup_address: 'Demo Gate A', pickup_latitude: -26.52, pickup_longitude: 27.61, destination_address: 'Demo Shaft 1', destination_latitude: -26.5, destination_longitude: 27.65, vehicle_type: 'Sedan', passenger_count: 2 };
const about = async (who, id) => (await who('GET', '/api/notices')).body.notices.filter((n) => n.ride_id === id).map((n) => n.text);

test('one-step: a new request tells the controller (not the supervisor) and names the requester', async () => {
  const { as } = await setup({ NOTIFY: 'inapp' });
  const u = await as('requester1@example.test'), a = await as('admin@example.test'), s = await as('supervisor@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  const told = await about(a, id);
  assert.equal(told.length, 1);
  assert.match(told[0], /^New trip request from Demo Requester One: the trip from Demo Gate A to Demo Shaft 1 waits for your approval\.$/);
  assert.deepEqual(await about(s, id), []);
  assert.ok((await about(u, id)).every((t) => !t.startsWith('New trip request')), 'the requester is not told about their own request as work');
});

test('two-step: request tells the supervisor; endorse tells the controller; the supervisor is not told about their own step', async () => {
  const { as } = await setup({ NOTIFY: 'inapp', APPROVAL_CHAIN: 'two' });
  const u = await as('requester1@example.test'), a = await as('admin@example.test'), s = await as('supervisor@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  assert.deepEqual(await about(a, id), [], 'the controller has nothing to do yet');
  assert.match((await about(s, id))[0], /waits for your endorsement\.$/);
  assert.equal((await s('POST', `/api/rides/${id}/endorse`)).status, 200);
  assert.match((await about(a, id))[0], /^Demo Supervisor endorsed the trip from Demo Gate A to Demo Shaft 1\. It waits for your approval\.$/);
  assert.equal((await about(s, id)).length, 1, 'no second notice to the supervisor');
});

test('accept mode: a driver who declines sends the trip back to the controller with a notice', async () => {
  const { as } = await setup({ NOTIFY: 'inapp', DRIVER_ACCEPT: 'accept' });
  const u = await as('requester1@example.test'), a = await as('admin@example.test'), d = await as('driver1@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  await a('POST', `/api/rides/${id}/approve`); await a('POST', `/api/rides/${id}/assign`, { driver_id: 'd-1' });
  assert.equal((await d('POST', `/api/rides/${id}/decline`)).body.ride.status, 'approved');
  assert.ok((await about(a, id)).includes('Demo Driver One declined the trip from Demo Gate A to Demo Shaft 1. It needs another driver.'));
});

test('a requester who cancels tells the controller; a controller who cancels is not told about it', async () => {
  const { as } = await setup({ NOTIFY: 'inapp' });
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const mine = (await u('POST', '/api/rides', trip)).body.ride.id;
  await u('POST', `/api/rides/${mine}/cancel`);
  assert.ok((await about(a, mine)).some((t) => /^Demo Requester One cancelled the trip .* Nothing more is needed\.$/.test(t)));
  const theirs = (await u('POST', '/api/rides', trip)).body.ride.id;
  await a('POST', `/api/rides/${theirs}/cancel`);
  assert.ok(!(await about(a, theirs)).some((t) => /cancelled/.test(t)));
});

test('NOTIFY=off: nobody is told anything, the steps still work', async () => {
  const { as } = await setup({ APPROVAL_CHAIN: 'two' });
  const u = await as('requester1@example.test'), a = await as('admin@example.test'), s = await as('supervisor@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  assert.equal((await s('POST', `/api/rides/${id}/endorse`)).status, 200);
  for (const who of [u, a, s]) assert.deepEqual((await who('GET', '/api/notices')).body.notices, []);
});

test('NOTIFY=messages: hand-off notices also go through the delivery mode, never straight out', async () => {
  const { as } = await setup({ NOTIFY: 'messages' });
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  assert.equal((await about(a, id)).length, 1);
  const log = (await a('GET', '/api/outbox')).body;
  assert.ok(log.entries.length >= 2, 'requester and controller messages logged');
  assert.ok(log.entries.every((e) => e.action !== 'send' || e.redirected || e.recorded), 'nothing reached a real address');
});
