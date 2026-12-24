// Approval and records sweep (17 Dec 2026): who may decide a trip, double presses, who may list trips, and counts read
// strictly. Each test here failed on the code before this sweep. Invented demo people only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createDemoStore, DEMO_PASSWORD } from '../src/demo-store.mjs';
import { createSupabaseStore } from '../src/supabase-store.mjs';
import { createApp } from '../src/app.mjs';
import { loadSettings } from '../src/settings.mjs';
import { rideScope, canSeeRide, dutyConflict, allowedActions, buildActions, validateNewRide } from '../src/workflow.mjs';
import { wholeNumber } from '../src/numbers.mjs';
import { checkItems } from '../src/items.mjs';
import { checkPeople } from '../scripts/import.mjs';

const setup = async (env = {}) => {
  const store = await createDemoStore(); const app = createApp(store, { settings: loadSettings(env) });
  const as = async (email) => { let cookie = ''; const call = async (method, path, body, query) => { const r = await app({ method, path, query, body, headers: { host: 'x.test', origin: 'http://x.test', cookie } }); if (r.setCookie) cookie = r.setCookie.split(';')[0]; return r; }; await call('POST', '/api/login', { email, password: DEMO_PASSWORD }); return call; };
  const promote = (id, type) => { store.users.find((u) => u.id === id).user_type = type; };
  return { store, as, promote };
};
const trip = { pickup_address: 'Demo Gate A', pickup_latitude: -26.52, pickup_longitude: 27.61, destination_address: 'Demo Shaft 1', destination_latitude: -26.5, destination_longitude: 27.65, vehicle_type: 'Sedan', passenger_count: 2 };

// --- 1. Nobody decides their own trip -------------------------------------------------------------------------------
test('a requester who later becomes a controller cannot approve or reject their own trip (and gets no button)', async () => {
  const { as, promote, store } = await setup();
  const u = await as('requester1@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  promote('u-1', 'admin'); // e.g. a requester made controller keeps their open requests
  const page = await u('GET', `/api/rides/${id}`);
  assert.deepEqual(page.body.ride.actions, ['cancel'], 'no Approve or Reject button on their own trip');
  const r = await u('POST', `/api/rides/${id}/approve`);
  assert.equal(r.status, 403); assert.match(r.body.error, /You asked for this trip/);
  assert.equal((await u('POST', `/api/rides/${id}/reject`, { reason: 'x' })).status, 403);
  assert.equal((await store.getRide(id)).status, 'pending');
  const a = await as('admin@example.test');
  assert.equal((await a(`POST`, `/api/rides/${id}/approve`)).status, 200, 'another controller still can');
});
test('two-step: the person who endorsed a trip cannot also approve it', async () => {
  const { as, promote, store } = await setup({ APPROVAL_CHAIN: 'two' });
  const u = await as('requester1@example.test'), s = await as('supervisor@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  assert.equal((await s('POST', `/api/rides/${id}/endorse`)).status, 200);
  promote('s-1', 'admin');
  assert.ok(!(await s('GET', `/api/rides/${id}`)).body.ride.actions.includes('approve'), 'no Approve button for the endorser');
  const r = await s('POST', `/api/rides/${id}/approve`);
  assert.equal(r.status, 403); assert.match(r.body.error, /You endorsed this trip/);
  assert.equal((await store.getRide(id)).status, 'endorsed');
  assert.equal((await (await as('admin@example.test'))('POST', `/api/rides/${id}/approve`)).status, 200);
});
test('dutyConflict: pure rule', () => {
  const ride = { user_id: 'u-1', status: 'pending' };
  assert.match(dutyConflict({ id: 'u-1' }, ride, 'approve'), /You asked/);
  assert.match(dutyConflict({ id: 'u-1' }, ride, 'endorse'), /You asked/);
  assert.equal(dutyConflict({ id: 'u-1' }, ride, 'cancel'), null, 'withdrawing is not deciding');
  assert.equal(dutyConflict({ id: 'a-1' }, ride, 'approve'), null);
  assert.match(dutyConflict({ id: 'a-1' }, ride, 'approve', [{ type: 'endorse', actor_id: 'a-1' }]), /You endorsed/);
  assert.equal(dutyConflict({ id: 'a-1' }, ride, 'reject', [{ type: 'endorse', actor_id: 'a-1' }]), null, 'the endorser may still reject');
  assert.match(dutyConflict({}, ride, 'approve'), /You asked/, 'no id: fails closed');
  assert.deepEqual(allowedActions({ id: 'u-1', user_type: 'admin' }, ride, buildActions()), ['cancel'], 'an admin requester keeps Cancel but gets no Approve or Reject');
});

// --- 2. Double presses and two controllers at once ------------------------------------------------------------------
test('two assigns of one trip at the same moment: one wins, the other is told to refresh', async () => {
  const { as, store } = await setup();
  const a = await as('admin@example.test'), a2 = await as('admin@example.test');
  const id = (await store.listRides({ user_type: 'admin' })).find((r) => r.status === 'approved').id;
  const [x, y] = await Promise.all([a('POST', `/api/rides/${id}/assign`, { driver_id: 'd-1' }), a2('POST', `/api/rides/${id}/assign`, { driver_id: 'd-2' })]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409]);
  assert.equal((await store.rideEvents(id)).filter((e) => e.type === 'assign').length, 1, 'one assign in the history');
  const busy = await Promise.all(['d-1', 'd-2'].map((d) => store.driverBusy(d)));
  assert.equal(busy.filter(Boolean).length, 1, 'exactly one driver holds the trip');
});
test('one driver assigned to two trips at the same moment: the second is refused', async () => {
  const { as, store } = await setup();
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const id1 = (await store.listRides({ user_type: 'admin' })).find((r) => r.status === 'approved').id;
  const id2 = (await u('POST', '/api/rides', trip)).body.ride.id; await a('POST', `/api/rides/${id2}/approve`);
  const [x, y] = await Promise.all([a('POST', `/api/rides/${id1}/assign`, { driver_id: 'd-1' }), a('POST', `/api/rides/${id2}/assign`, { driver_id: 'd-1' })]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409]);
  assert.equal((await store.listRides({ user_type: 'driver', id: 'd-1' })).filter((r) => r.status === 'assigned').length, 1);
});
test('a double press of Approve approves once', async () => {
  const { as, store } = await setup();
  const u = await as('requester1@example.test'), a = await as('admin@example.test');
  const id = (await u('POST', '/api/rides', trip)).body.ride.id;
  const res = await Promise.all([a('POST', `/api/rides/${id}/approve`), a('POST', `/api/rides/${id}/approve`)]);
  assert.deepEqual(res.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await store.rideEvents(id)).filter((e) => e.type === 'approve').length, 1);
});
test('hosted store: the database refusing a second busy trip for a driver reads as "not free", not a server error', async () => {
  const fake = async (url, opt = {}) => {
    if (url.includes('/auth/v1/token')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    if (url.includes('transport_drivers')) return new Response(JSON.stringify([{ id: 'd-1', is_available: true }]), { status: 200 });
    if (opt.method === 'GET' && url.includes('transport_rides')) return new Response('[]', { status: 200, headers: { 'content-range': '*/0' } });
    if (opt.method === 'PATCH') return new Response(JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "transport_rides_one_busy_trip_per_driver"' }), { status: 409 });
    return new Response('[]', { status: 200 });
  };
  const store = createSupabaseStore({ url: 'https://db.example.invalid', anonKey: 'k', email: 'e', password: 'p' }, fake);
  await assert.rejects(store.transition({ id: 'r-1', status: 'approved' }, { id: 'a-1' }, 'assign', 'assigned', { driver_id: 'd-1' }), (e) => e.code === 'CONFLICT' && /not free/.test(e.message));
});

// --- 3. Listing trips is closed by default --------------------------------------------------------------------------
test('a person with a role the app does not know lists and opens no trips', async () => {
  const { as, promote, store } = await setup();
  const c = await as('requester2@example.test'); promote('u-2', 'viewer');
  const list = await c('GET', '/api/rides');
  assert.equal(list.status, 200); assert.deepEqual(list.body.rides, [], 'not everyone\'s trips');
  const any = (await store.listRides({ user_type: 'admin' }))[0].id;
  assert.equal((await c('GET', `/api/rides/${any}`)).status, 404);
  assert.deepEqual(await store.listRides({ user_type: 'user' }), [], 'a requester with no id sees nothing');
});
test('rideScope / canSeeRide: pure rule', () => {
  assert.deepEqual(rideScope({ user_type: 'admin' }), { all: true });
  assert.deepEqual(rideScope({ id: 's', user_type: 'supervisor' }), { all: true });
  assert.deepEqual(rideScope({ id: 'u', user_type: 'user' }), { user_id: 'u' });
  assert.deepEqual(rideScope({ id: 'd', user_type: 'driver' }), { driver_id: 'd' });
  for (const u of [{ id: 'x', user_type: 'viewer' }, { id: 'x', user_type: '' }, { id: 'x' }, null, { user_type: 'driver' }]) assert.deepEqual(rideScope(u), { none: true });
  assert.ok(canSeeRide({ id: 'u', user_type: 'user' }, { user_id: 'u' }));
  assert.ok(!canSeeRide({ id: 'u', user_type: 'user' }, { user_id: 'v' }));
  assert.ok(!canSeeRide({ user_type: 'driver' }, { driver_id: undefined }), 'no id never matches an empty driver');
});

// --- 4. Counts read strictly ----------------------------------------------------------------------------------------
test('passenger counts and part quantities: only plain whole numbers', () => {
  for (const bad of ['0x10', '1e1', '2.5', '1 234', '2,5', ' ', true, [3], 1.5]) assert.ok(Number.isNaN(wholeNumber(bad)), String(bad));
  assert.equal(wholeNumber(' 12 '), 12); assert.equal(wholeNumber(4), 4);
  const base = { ...trip, scheduled_at: '' };
  for (const pc of ['0x10', '1e1', true]) assert.ok(validateNewRide({ ...base, passenger_count: pc }).errors?.passenger_count, `passengers ${pc}`);
  assert.equal(validateNewRide({ ...base, passenger_count: '6' }).value.passenger_count, 6);
  assert.match(checkItems([{ qty: '1e2', description: 'Seal kit' }]).error, /whole number/);
  assert.match(checkItems([{ qty: '0x5', description: 'Seal kit' }]).error, /whole number/);
  assert.equal(checkItems([{ qty: '3', description: 'Seal kit' }]).items[0].qty, 3);
});

test('people import: a supervisor can be loaded (two-step approval needs one); unknown roles still refused', () => {
  const row = { email: 'sup@example.test', user_type: 'supervisor', name: 'Demo' };
  assert.deepEqual(checkPeople([row]).problems, []);
  assert.match(checkPeople([{ ...row, user_type: 'boss' }]).problems[0], /user, admin, supervisor or driver/);
});

// --- 5. 004 on a throwaway Postgres 16 ------------------------------------------------------------------------------
const asPg = process.getuid?.() === 0;
const psql = (db, sql) => {
  const args = ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', db];
  const [cmd, a] = asPg ? ['runuser', ['-u', 'postgres', '--', 'psql', ...args]] : ['psql', args];
  return execFileSync(cmd, a, { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } }).trim();
};
let pg = true; try { psql('postgres', 'select 1'); } catch { pg = false; }
const file = (f) => readFileSync(new URL(`../database/supabase/${f}`, import.meta.url), 'utf8');
const STUB = `do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists apps_private; grant usage on schema apps_private to authenticated;
create or replace function apps_private.has_app_role(app text, roles text[]) returns boolean language sql stable as $f$ select false $f$;`;
test('004: one live trip per driver in the database; finished trips do not count; safe to re-run', { skip: pg ? false : 'no local Postgres running' }, () => {
  const db = 'tripdesk_busy_' + randomBytes(4).toString('hex');
  psql('postgres', `create database ${db}`);
  try {
    psql(db, STUB); psql(db, file('001_transport_tables.sql')); psql(db, file('demo_seed.sql'));
    psql(db, file('004_one_busy_trip_per_driver.sql')); psql(db, file('004_one_busy_trip_per_driver.sql'));
    assert.equal(psql(db, "select count(*) from pg_indexes where indexname = 'transport_rides_one_busy_trip_per_driver'"), '1');
    const busyBefore = psql(db, "select count(*) from public.transport_rides where driver_id = 'd-2' and status in ('offered','assigned','in_progress')");
    assert.equal(busyBefore, '1', 'the seed has Driver Two on the way');
    let msg = ''; try { psql(db, "update public.transport_rides set status = 'assigned', driver_id = 'd-2' where id = 'demo-r-2'"); } catch (e) { msg = String(e.stderr || e); }
    assert.match(msg, /duplicate key|transport_rides_one_busy_trip_per_driver/);
    psql(db, "update public.transport_rides set status = 'assigned', driver_id = 'd-1' where id = 'demo-r-2'"); // Driver One only has a completed trip
    assert.equal(psql(db, "select status from public.transport_rides where id = 'demo-r-2'"), 'assigned');
  } finally { psql('postgres', `drop database if exists ${db}`); }
});
