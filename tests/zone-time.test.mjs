// Times in the operation's zone whatever zone the server runs in (src/zone-time.mjs). A host such as Vercel runs in UTC; an
// on-site server may run in Johannesburg time. These tests move this process between zones and expect the same answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appTimeZone, zonedInstant, zonedToday, zonedDateTime, zoneOffsetMinutes, isTimeZone, DEFAULT_TIME_ZONE } from '../src/zone-time.mjs';
import { toCsv } from '../src/reports.mjs';
import { tripSheetHtml } from '../src/documents.mjs';
import { loadOrg } from '../src/org.mjs';
import { fromDbTime } from '../src/live-store.mjs';

const inZone = (tz, fn) => { const old = process.env.TZ; process.env.TZ = tz; try { return fn(); } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; } };
const SERVERS = ['UTC', 'Africa/Johannesburg', 'America/New_York'];
const JHB = 'Africa/Johannesburg';

test('the helper: typed times, today, offsets and the deployment zone', () => {
  for (const srv of SERVERS) inZone(srv, () => {
    assert.equal(zonedInstant('2026-12-20T09:00', JHB)?.toISOString(), '2026-12-20T07:00:00.000Z', srv);
    assert.equal(zonedToday(JHB, new Date('2026-12-19T22:30:00Z')), '2026-12-20', srv);
    assert.equal(zonedDateTime('2026-12-17T22:30:00Z', JHB), '2026-12-18 00:30', srv);
  });
  assert.equal(zonedInstant('2026-07-01T09:00', 'Europe/London')?.toISOString(), '2026-07-01T08:00:00.000Z', 'summer time');
  for (const bad of ['', 'tomorrow', '2026-02-31T09:00', '2026-12-20']) assert.equal(zonedInstant(bad, JHB), null, bad);
  assert.equal(zoneOffsetMinutes(new Date('2026-12-20T07:00:00Z'), JHB), 120);
  assert.equal(appTimeZone({}), DEFAULT_TIME_ZONE);
  assert.equal(appTimeZone({ APP_TIME_ZONE: ' Europe/London ' }), 'Europe/London');
  assert.equal(appTimeZone({ APP_TIME_ZONE: 'Mars/Olympus' }), DEFAULT_TIME_ZONE, 'an unknown name falls back');
  assert.ok(isTimeZone(JHB)); assert.ok(!isTimeZone('SAST'));
});

test('trips CSV: a trip asked for at 00:30 on 18 December reads 2026-12-18 00:30, not 2026-12-17T22:30Z, on any server', () => {
  for (const srv of SERVERS) inZone(srv, () => {
    const csv = toCsv([{ id: 't1', status: 'pending', created_at: '2026-12-17T22:30:00.000Z', requester: 'Demo Requester' }]);
    assert.match(csv, /\r\nt1,2026-12-18 00:30,/, srv);
    assert.doesNotMatch(csv, /2026-12-17/, srv);
  });
});

test('trip sheet printed at 00:30 on 1 January: dated 1 January and numbered in the new year, on any server', () => {
  const ride = { id: 'r-42', status: 'pending', kind: 'people', pickup_address: 'Demo Gate A', destination_address: 'Demo Shaft 1', requester: 'Demo Requester', vehicle_type: 'Sedan', passenger_count: 1 };
  for (const srv of SERVERS) inZone(srv, () => {
    const h = tripSheetHtml(ride, [], loadOrg({}), new Date('2026-12-31T22:30:00Z'));
    assert.match(h, /TRH-TRP-2027-000042/, srv);
    assert.match(h, /1 January 2027/, srv);
    assert.doesNotMatch(h, /TRH-TRP-2026-|31 December 2026/, srv);
  });
});

test('live store: a time the database keeps in UTC reads back unchanged when the server runs in local time', () => {
  // The pool sets the session to UTC (+00:00) and the driver builds a Date from those digits on the server's own clock:
  // '2026-12-17 08:00:00' arrives as new Date(2026, 11, 17, 8, 0, 0). It must come out as 08:00 UTC, whatever the server zone.
  for (const srv of SERVERS) inZone(srv, () => {
    assert.equal(fromDbTime(new Date(2026, 11, 17, 8, 0, 0)), '2026-12-17T08:00:00.000Z', srv);
    assert.equal(fromDbTime(new Date(2026, 11, 17, 8, 0, 0, 250)), '2026-12-17T08:00:00.250Z', srv);
  });
});
