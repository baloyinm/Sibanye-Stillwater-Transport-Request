// Round 52: reports read every trip in their date range (filtered in the database, in pages), not the 500-row work list.
// Made-up rows and a fake database only; nothing leaves this machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSupabaseStore, REPORT_PAGE } from '../src/supabase-store.mjs';

function fakeDb(total) {
  const calls = [];
  const rows = Array.from({ length: total }, (_, i) => ({ id: `r${i}`, user_id: 'u1', status: 'completed', created_at: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString() }));
  const fetchFn = async (url) => {
    if (url.includes('/auth/v1/token')) return { ok: true, json: async () => ({ access_token: 't', expires_in: 3600 }) };
    const u = new URL(url); calls.push(u.searchParams);
    const off = Number(u.searchParams.get('offset') ?? 0), lim = Number(u.searchParams.get('limit') ?? 1e9);
    const body = JSON.stringify(rows.slice(off, off + lim));
    return { ok: true, text: async () => body, headers: { get: () => null } };
  };
  return { fetchFn, calls };
}
const cfg = { url: 'https://abcd.supabase.co', anonKey: 'k', email: 'server@example.test', password: 'x' };

test('a report reads past 500 and past one page, with the dates sent to the database', async () => {
  const { fetchFn, calls } = fakeDb(REPORT_PAGE + 250);
  const store = createSupabaseStore(cfg, fetchFn);
  const all = await store.listRides({ user_type: 'admin', id: 'a' }, { report: true, from: '2026-01-01', to: '2026-12-31' });
  assert.equal(all.length, REPORT_PAGE + 250);
  const rideCalls = calls.filter((q) => q.has('offset'));
  assert.equal(rideCalls.length, 2);
  assert.deepEqual(rideCalls[0].getAll('created_at'), ['gte.2026-01-01T00:00:00.000Z', 'lte.2026-12-31T00:00:00.000Z']);
});

test('the work list stays the newest 500, in one request', async () => {
  const { fetchFn, calls } = fakeDb(800);
  const store = createSupabaseStore(cfg, fetchFn);
  const list = await store.listRides({ user_type: 'admin', id: 'a' });
  assert.equal(list.length, 500);
  assert.equal(calls.length, 1);
});

test('the retention run reads trips older than the cut-off, not the newest 500', () => {
  const src = readFileSync(new URL('../scripts/retention.mjs', import.meta.url), 'utf8');
  assert.match(src, /listRides\(\{ user_type: 'admin' \}, \{ report: true, to: cutoff \}\)/);
});
