// Trip messages: the people on a trip write to each other inside the app, the others get a notice that never carries the words.
// Invented demo people and places only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore } from '../src/demo-store.mjs';
import { createApp } from '../src/app.mjs';
import { loadSettings } from '../src/settings.mjs';
import { loadOrg } from '../src/org.mjs';
import { createMessenger } from '../src/messaging.mjs';
import { createSupabaseStore } from '../src/supabase-store.mjs';

const trip = { pickup_address: 'Demo Gate A', pickup_latitude: -26.52, pickup_longitude: 27.61, destination_address: 'Demo Shaft 1', destination_latitude: -26.5, destination_longitude: 27.65, vehicle_type: 'Sedan', passenger_count: 2 };
const WORDS = 'The blue folder is at the demo gate office.';
async function setup(env = {}, cfg = {}) {
  const store = cfg.store ?? await createDemoStore();
  const app = createApp(store, { settings: loadSettings({ NOTIFY: 'inapp', ...env }), ...cfg.app });
  const as = async (email) => {
    let cookie = '';
    const call = async (method, path, body, query) => { const r = await app({ method, path, query, body, headers: { host: 'x.test', origin: 'http://x.test', cookie } }); if (r.setCookie) cookie = r.setCookie.split(';')[0]; return r; };
    const r = await call('POST', '/api/login', { email, password: 'demo-password-001' }); assert.equal(r.status, 200, `sign in ${email}`);
    return call;
  };
  return { store, as };
}
const newTrip = async (u) => (await u('POST', '/api/rides', trip)).body.ride.id;

test('requester writes on own trip: the controller is told without the words; others cannot see or write', async () => {
  const { as } = await setup();
  const u = await as('requester1@example.test'), a = await as('admin@example.test'), u2 = await as('requester2@example.test'), d2 = await as('driver2@example.test');
  const id = await newTrip(u);
  const r = await u('POST', `/api/rides/${id}/messages`, { text: WORDS });
  assert.equal(r.status, 201); assert.equal(r.body.message.text, WORDS); assert.equal(r.body.message.author, 'Demo Requester One');
  assert.deepEqual(r.body.told, ['the controller']); assert.equal(r.body.notified, true);
  const n = (await a('GET', '/api/notices')).body;
  const note = n.notices.find((x) => x.ride_id === id && x.text.startsWith('New message'));
  assert.ok(note, 'the controller has a notice for this trip'); assert.ok(!note.text.includes('blue folder'), 'the notice never carries the words');
  assert.match(note.text, /Demo Requester One/); assert.ok(n.unread >= 1);
  const seen = await a('GET', `/api/rides/${id}`); assert.equal(seen.body.messages.length, 1); assert.equal(seen.body.canWrite, true);
  assert.equal((await a('GET', `/api/rides/${id}/messages`)).body.messages[0].text, WORDS);
  for (const other of [u2, d2]) {
    assert.equal((await other('GET', `/api/rides/${id}/messages`)).status, 404, 'not on the trip: not found');
    assert.equal((await other('POST', `/api/rides/${id}/messages`, { text: 'hello' })).status, 404);
  }
});

test('controller writes after assigning: requester and driver are told; the driver replies; reading one trip clears only its notices', async () => {
  const { as } = await setup();
  const u = await as('requester1@example.test'), a = await as('admin@example.test'), d = await as('driver1@example.test');
  const id = await newTrip(u); const other = await newTrip(u);
  await a('POST', `/api/rides/${id}/approve`); await a('POST', `/api/rides/${id}/assign`, { driver_id: 'd-1' }); await a('POST', `/api/rides/${other}/approve`);
  const r = await a('POST', `/api/rides/${id}/messages`, { text: 'Please wait at the second gate.' });
  assert.equal(r.status, 201); assert.deepEqual(r.body.told.sort(), ['the driver', 'the requester']);
  const reply = await d('POST', `/api/rides/${id}/messages`, { text: 'On my way, 10 minutes.' });
  assert.deepEqual(reply.body.told.sort(), ['the controller', 'the requester']);
  const thread = (await u('GET', `/api/rides/${id}`)).body.messages.map((m) => m.author);
  assert.deepEqual(thread, ['Demo Controller', 'Demo Driver One'], 'oldest first, with names');
  const before = (await u('GET', '/api/notices')).body;
  assert.ok(before.notices.some((n) => n.ride_id === other && !n.read_at));
  assert.equal((await u('POST', '/api/notices/read', { ride_id: id })).status, 200);
  const after = (await u('GET', '/api/notices')).body;
  assert.ok(after.notices.filter((n) => n.ride_id === id).every((n) => n.read_at), 'this trip read');
  assert.ok(after.notices.some((n) => n.ride_id === other && !n.read_at), 'the other trip still unread');
  assert.ok(after.unread < before.unread);
  assert.equal((await u('POST', '/api/notices/read', { ride_id: 'bad id!' })).status, 422);
});

test('checks: empty and too long refused; a second press of Send makes no copy and tells nobody twice', async () => {
  const { as } = await setup();
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const id = await newTrip(u);
  assert.equal((await u('POST', `/api/rides/${id}/messages`, { text: '   ' })).status, 422);
  assert.match((await u('POST', `/api/rides/${id}/messages`, { text: 'x'.repeat(1001) })).body.errors.text, /under 1000/);
  const [one, two] = [await u('POST', `/api/rides/${id}/messages`, { text: 'Two bags as well.' }), await u('POST', `/api/rides/${id}/messages`, { text: 'Two bags as well.' })];
  assert.equal(one.status, 201); assert.equal(two.status, 200); assert.equal(two.body.duplicate, true); assert.equal(two.body.message.id, one.body.message.id);
  assert.equal((await u('GET', `/api/rides/${id}/messages`)).body.messages.length, 1);
  const notes = (await a('GET', '/api/notices')).body.notices.filter((n) => n.ride_id === id && n.text.startsWith('New message'));
  assert.equal(notes.length, 1, 'one notice for one message');
});

test('two-step approval: a message on a pending trip also tells the supervisor', async () => {
  const { as } = await setup({ APPROVAL_CHAIN: 'two' });
  const u = await as('requester1@example.test'), s = await as('supervisor@example.test');
  const id = await newTrip(u);
  assert.deepEqual((await u('POST', `/api/rides/${id}/messages`, { text: 'Urgent, shift starts at six.' })).body.told.sort(), ['the controller', 'the supervisor']);
  assert.ok((await s('GET', '/api/notices')).body.notices.some((n) => n.ride_id === id && n.text.startsWith('New message')));
  assert.equal((await s('POST', `/api/rides/${id}/messages`, { text: 'Seen. Endorsing now.' })).status, 201, 'the supervisor may write too');
});

test('NOTIFY=messages: the email and SMS say only that there is a message, never the words; recorded, not sent', async () => {
  const got = [];
  const capture = (name) => ({ name, async send(m) { got.push(m); return { status: 'sent', providerId: 'recorded-not-sent' }; } });
  const env = { COMMS_REDIRECT_EMAIL: 'inbox@example.test', COMMS_REDIRECT_PHONE: '+27000000999' };
  const messenger = createMessenger({ org: loadOrg({}), env, emailProvider: capture('email'), smsProvider: capture('sms') });
  const { as } = await setup({ NOTIFY: 'messages' }, { app: { messenger } });
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const id = await newTrip(u); await a('POST', `/api/rides/${id}/approve`); await a('POST', `/api/rides/${id}/assign`, { driver_id: 'd-1' });
  got.length = 0;
  await a('POST', `/api/rides/${id}/messages`, { text: WORDS });
  assert.ok(got.length >= 3, 'requester email, driver email and SMS');
  for (const m of got) {
    assert.ok(!JSON.stringify(m).includes('blue folder'), 'the words stay behind the sign-in');
    assert.ok([].concat(m.to).every((t) => ['inbox@example.test', '+27000000999'].includes(t)), 'redirect: test inbox and number only');
  }
  const log = (await a('GET', '/api/outbox')).body;
  assert.deepEqual(log.providers, { email: 'none', sms: 'none' });
  assert.ok(log.entries.every((e) => e.recorded === true), 'labelled as recorded, not sent');
});

test('TRIP_MESSAGES=off: no thread and no writing', async () => {
  const { as } = await setup({ TRIP_MESSAGES: 'off' });
  const u = await as('requester1@example.test'); const id = await newTrip(u);
  const r = await u('GET', `/api/rides/${id}`); assert.equal(r.body.messages, null); assert.match(r.body.messagesNote, /switched off/);
  assert.equal((await u('POST', `/api/rides/${id}/messages`, { text: 'hello' })).status, 404);
});

test('retention: an anonymised trip has its message words and its notices removed and takes no new ones', async () => {
  const { store, as } = await setup();
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const id = await newTrip(u); await u('POST', `/api/rides/${id}/messages`, { text: WORDS }); await a('POST', `/api/rides/${id}/cancel`);
  await store.anonymiseRides([id]);
  const r = await a('GET', `/api/rides/${id}`); assert.equal(r.body.messages[0].text, '[removed]'); assert.equal(r.body.canWrite, false);
  for (const who of [u, a]) assert.ok(!(await who('GET', '/api/notices')).body.notices.some((n) => n.ride_id === id), 'notices repeat the addresses, so they go too');
  assert.equal((await a('POST', `/api/rides/${id}/messages`, { text: 'Anything?' })).status, 409);
});

test('server without the 003 table: the trip still opens, writing says it is not set up (Supabase store, fake database)', async () => {
  const fake = async (url, init = {}) => {
    const res = (status, body) => new Response(body === undefined ? '' : JSON.stringify(body), { status, headers: { 'content-range': '0-0/0' } });
    if (url.includes('/auth/v1/token')) return res(200, { access_token: 'example-token', expires_in: 3600 });
    if (url.includes('/rest/v1/transport_trip_messages')) return res(404, { code: 'PGRST205', message: 'Could not find the table' });
    return res(200, []);
  };
  const sb = createSupabaseStore({ url: 'https://db.example.invalid', anonKey: 'test-key-001', email: 'server@example.test', password: 'example-password' }, fake);
  await assert.rejects(sb.listTripMessages('r-1'), (e) => e.code === 'NOT_SET_UP');
  await assert.rejects(sb.addTripMessage('r-1', 'u-1', 'hi'), (e) => e.code === 'NOT_SET_UP');
  // the app over a store whose messages table is missing
  const demo = await createDemoStore(); const missing = () => Promise.reject(Object.assign(new Error('not set up'), { code: 'NOT_SET_UP' }));
  Object.assign(demo, { listTripMessages: missing, addTripMessage: missing, countTripMessages: missing });
  const { as } = await setup({}, { store: demo });
  const u = await as('requester1@example.test'); const id = await newTrip(u);
  const r = await u('GET', `/api/rides/${id}`); assert.equal(r.status, 200); assert.equal(r.body.messages, null); assert.match(r.body.messagesNote, /not set up/);
  assert.equal((await u('POST', `/api/rides/${id}/messages`, { text: 'hello' })).status, 503);
});
