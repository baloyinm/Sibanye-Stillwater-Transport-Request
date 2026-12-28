// Round 42 (TR3): who may do what, per role: requester, supervisor (approver), controller (transport office), driver.
// Runs the real app on the sample store; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore, DEMO_PASSWORD } from '../src/demo-store.mjs';
import { createApp } from '../src/app.mjs';

async function setup() {
  const store = await createDemoStore(), app = createApp(store), H = { host: 'x.test', origin: 'http://x.test' };
  const as = async (email) => {
    let cookie = '';
    const call = async (method, path, body, query) => { const r = await app({ method, path, query, body, headers: { ...H, cookie } }); if (r.setCookie) cookie = r.setCookie.split(';')[0]; return r; };
    await call('POST', '/api/login', { email, password: DEMO_PASSWORD }); return call;
  };
  return { requester: await as('requester1@example.test'), supervisor: await as('supervisor@example.test'), controller: await as('admin@example.test'), driver: await as('driver1@example.test') };
}
const trip = { pickup_address: 'Main gate', pickup_latitude: -26.52, pickup_longitude: 27.61, destination_address: 'Shaft 1', destination_latitude: -26.5, destination_longitude: 27.65, vehicle_type: 'Sedan', passenger_count: 2, reason: 'Inspection' };

test('only a requester asks for a trip', async () => {
  const r = await setup();
  assert.equal((await r.requester('POST', '/api/rides', trip)).status, 201);
  for (const who of ['supervisor', 'controller', 'driver']) assert.equal((await r[who]('POST', '/api/rides', trip)).status, 403, who);
});
test('only the controller lists drivers and adds places', async () => {
  const r = await setup();
  assert.equal((await r.controller('GET', '/api/drivers')).status, 200);
  for (const who of ['requester', 'supervisor', 'driver']) {
    assert.equal((await r[who]('GET', '/api/drivers')).status, 403, who + ' drivers');
    assert.equal((await r[who]('POST', '/api/places', { name: 'Workshop' })).status, 403, who + ' places');
  }
});
test('an approved trip is assigned by the controller only; a driver cannot see a trip that is not theirs', async () => {
  const r = await setup();
  const id = (await r.requester('POST', '/api/rides', trip)).body.ride.id;
  assert.equal((await r.driver('POST', `/api/rides/${id}/approve`)).status, 404);
  assert.equal((await r.controller('POST', `/api/rides/${id}/approve`)).body.ride.status, 'approved');
  for (const who of ['requester', 'supervisor']) assert.equal((await r[who]('POST', `/api/rides/${id}/assign`, { driver_id: 'd-1' })).status, 403, who);
  assert.equal((await r.driver('POST', `/api/rides/${id}/start`)).status, 404, 'not assigned to this driver yet');
  assert.equal((await r.controller('POST', `/api/rides/${id}/assign`, { driver_id: 'd-1' })).body.ride.status, 'assigned');
  assert.equal((await r.requester('POST', `/api/rides/${id}/start`)).status, 403, 'only the driver starts the trip');
});
