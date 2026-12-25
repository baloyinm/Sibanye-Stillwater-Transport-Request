// Round 38: the live sample rows show ordinary names, places and purposes before the owner's SQL runs; real values pass unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanValue, cleanText } from '../src/sample-display.mjs';

test('sample people stored as "Demo" + a role word get their ordinary names', () => {
  assert.deepEqual(cleanValue({ id: 'u-1', name: 'Demo', surname: 'Requester One', mining_operation: 'Demo Operation', specific_site: 'Demo Site' }),
    { id: 'u-1', name: 'Thabo', surname: 'Mokoena', mining_operation: 'Marula Mine', specific_site: 'Main site' });
  assert.deepEqual(cleanValue([{ p: { name: 'Demo', surname: 'Requester Two' }, d: { name: 'Demo', surname: 'Driver One' } }]),
    [{ p: { name: 'Palesa', surname: 'Nkosi' }, d: { name: 'Sizwe', surname: 'Ndlovu' } }]);
});
test('places, plates, purposes and notices read as a client would write them', () => {
  assert.equal(cleanText('Demo Gate A'), 'Main gate');
  assert.equal(cleanText('Demo Rotables Depot'), 'Rotables depot');
  assert.equal(cleanText('DEMO 002 GP'), 'TDK 002 GP');
  assert.equal(cleanText('Demo: shift change run'), 'Shift change run');
  assert.equal(cleanText('Demo: example rejection'), 'Team to shaft for the inspection');
  assert.equal(cleanText('WALK-1202 reports proof'), 'Reports for the hostel office');
  assert.equal(cleanText('Demo Requester One asked for a trip from Demo Gate A to Demo Shaft 1.'), 'Thabo Mokoena asked for a trip from Main gate to Shaft 1.');
});
test('real values pass unchanged', () => {
  const real = { id: 'r-9', name: 'Lindiwe', surname: 'Dube', pickup_address: 'Gate 3', passenger_count: 2, at: null, hash: '$2b$10$abcDemoxyz' };
  assert.deepEqual(cleanValue(real), real);
});
