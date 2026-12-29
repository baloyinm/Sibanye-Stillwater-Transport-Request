// Round 43 workflow proof, (d) the double press (docs/WORKFLOW-MAP.md): Assign (controller), Start and Complete (driver),
// each pressed twice at once. One completion, one history line, one notice to the requester; the second press is refused
// with a plain message and changes nothing. Runs the real app on the sample store; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore, DEMO_PASSWORD } from '../src/demo-store.mjs';
import { createApp } from '../src/app.mjs';
import { loadSettings } from '../src/settings.mjs';

async function setup() {
  const store = await createDemoStore(), app = createApp(store, { settings: loadSettings({ NOTIFY: 'inapp' }) }),   // notices inside the app on
    H = { host: 'x.test', origin: 'http://x.test' };
  const as = async (email) => {
    let cookie = '';
    const call = async (method, path, body, query) => { const r = await app({ method, path, query, body, headers: { ...H, cookie } }); if (r.setCookie) cookie = r.setCookie.split(';')[0]; return r; };
    await call('POST', '/api/login', { email, password: DEMO_PASSWORD }); return call;
  };
  return { store, requester: await as('requester1@example.test'), controller: await as('admin@example.test'), driver: await as('driver1@example.test') };
}
const trip = { pickup_address: 'Main gate', pickup_latitude: -26.52, pickup_longitude: 27.61, destination_address: 'Shaft 1', destination_latitude: -26.5, destination_longitude: 27.65, vehicle_type: 'Sedan', passenger_count: 2, reason: 'Inspection' };

async function twice(call, path, body) {
  const [a, b] = await Promise.all([call('POST', path, body), call('POST', path, body)]);
  return [a, b].sort((x, y) => x.status - y.status);
}

test('Assign, Start and Complete pressed twice: one completion and one history line each, no second notice', async () => {
  const r = await setup();
  const id = (await r.requester('POST', '/api/rides', trip)).body.ride.id;
  assert.equal((await r.controller('POST', `/api/rides/${id}/approve`)).body.ride.status, 'approved');
  const notices = async () => (await r.requester('GET', '/api/notices')).body.notices.filter((n) => String(n.ride_id) === String(id)).length;
  for (const [who, action, body, status] of [['controller', 'assign', { driver_id: 'd-1' }, 'assigned'], ['driver', 'start', undefined, 'in_progress'], ['driver', 'complete', undefined, 'completed']]) {
    const before = { events: (await r.store.rideEvents(id)).length, notices: await notices() };
    const [ok, again] = await twice(r[who], `/api/rides/${id}/${action}`, body);
    assert.equal(ok.status, 200, `${action}: first press`);
    assert.equal(ok.body.ride.status, status);
    assert.ok(again.status >= 400 && again.status < 500, `${action}: the second press is refused (${again.status})`);
    assert.ok(again.body.error, `${action}: the second press says why`);
    const events = await r.store.rideEvents(id);
    assert.equal(events.length, before.events + 1, `${action}: one history line`);
    assert.equal(await notices(), before.notices + 1, `${action}: one notice to the requester`);
  }
});
