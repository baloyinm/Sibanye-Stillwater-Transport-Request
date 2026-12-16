// Parts (rotables) list: a quantity, a part and an optional reference per line; nothing guessed. Made-up parts only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readItemLine, checkItems, itemsOf, formatItem } from '../src/items.mjs';
import { createDemoStore } from '../src/demo-store.mjs';
import { createApp } from '../src/app.mjs';
import { loadSettings } from '../src/settings.mjs';
import { tripSheetHtml } from '../src/documents.mjs';
import { loadOrg } from '../src/org.mjs';

test('line reader: the usual ways people write a quantity, and none guessed', () => {
  assert.deepEqual(readItemLine('2 x Seal kit'), { description: 'Seal kit', qty: 2, ref: null });
  assert.deepEqual(readItemLine('Seal kit x 3'), { description: 'Seal kit', qty: 3, ref: null });
  assert.deepEqual(readItemLine('4 off Demo pump housing'), { description: 'Demo pump housing', qty: 4, ref: null });
  assert.deepEqual(readItemLine('Bearing, qty: 6'), { description: 'Bearing', qty: 6, ref: null });
  assert.deepEqual(readItemLine('- Gearbox [ref GB-7]'), { description: 'Gearbox', qty: null, ref: 'GB-7' });
  assert.deepEqual(readItemLine('Cable 3x2'), { description: 'Cable 3x2', qty: null, ref: null }, 'a size is not a quantity');
  const back = formatItem({ description: 'Seal kit', qty: 2, ref: 'SK-01' });
  assert.equal(back, '2 x Seal kit [ref SK-01]'); assert.deepEqual(readItemLine(back), { description: 'Seal kit', qty: 2, ref: 'SK-01' });
});
test('form rows: quantity 1 to 999 is required, references are checked, blank rows ignored', () => {
  assert.deepEqual(checkItems([{ qty: '2', description: ' Seal  kit ', ref: 'SK-01' }, { qty: '', description: '', ref: '' }]), { items: [{ description: 'Seal kit', qty: 2, ref: 'SK-01' }], text: '2 x Seal kit [ref SK-01]' });
  assert.match(checkItems([{ qty: '', description: 'Seal kit' }]).error, /Part 1: say how many/);
  assert.match(checkItems([{ qty: '1.5', description: 'Seal kit' }]).error, /whole number/);
  assert.match(checkItems([{ qty: '1000', description: 'Seal kit' }]).error, /1 to 999/);
  assert.match(checkItems([{ qty: '1', description: 'Seal kit', ref: 'bad<ref>' }]).error, /reference/);
  assert.match(checkItems([{ qty: '1', description: 'x'.repeat(101) }]).error, /under 100/);
  assert.match(checkItems([]).error, /List the parts/);
  assert.match(checkItems(Array.from({ length: 21 }, () => ({ qty: 1, description: 'Seal kit' }))).error, /at most 20/);
});
test('older text lists still work; a line with no quantity keeps none', () => {
  const c = checkItems('Pump housing\n2 x Seal kit');
  assert.equal(c.text, 'Pump housing\n2 x Seal kit'); assert.equal(c.items[0].qty, null);
  assert.deepEqual(itemsOf(c.text).map((x) => x.qty), [null, 2]);
});
test('parts trip through the app and onto the trip sheet', async () => {
  const store = await createDemoStore(); const app = createApp(store, { settings: loadSettings({ ROTABLES: 'on' }) });
  let cookie = ''; const call = async (m, p, b) => { const r = await app({ method: m, path: p, body: b, headers: { host: 'x.test', origin: 'http://x.test', cookie } }); if (r.setCookie) cookie = r.setCookie.split(';')[0]; return r; };
  await call('POST', '/api/login', { email: 'requester1@example.test', password: 'demo-password-001' });
  const base = { kind: 'parts', pickup_address: 'Demo Rotables Depot', pickup_latitude: -26.51, pickup_longitude: 27.6, destination_address: 'Demo Shaft 1', destination_latitude: -26.5, destination_longitude: 27.65, vehicle_type: 'Bakkie' };
  const bad = await call('POST', '/api/rides', { ...base, items: [{ qty: '', description: 'Seal kit' }] });
  assert.equal(bad.status, 422); assert.match(bad.body.errors.items, /how many/);
  const ok = await call('POST', '/api/rides', { ...base, items: [{ qty: 2, description: 'Seal kit', ref: 'SK-01' }, { qty: 1, description: 'Demo pump housing' }] });
  assert.equal(ok.status, 201); assert.equal(ok.body.ride.items, '2 x Seal kit [ref SK-01]\n1 x Demo pump housing');
  const html = tripSheetHtml(ok.body.ride, await store.rideEvents(ok.body.ride.id), loadOrg({}));
  assert.ok(html.includes('2 x Seal kit [ref SK-01]'), 'the sheet lists quantity and reference');
});
