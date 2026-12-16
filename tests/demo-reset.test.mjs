// Real-database proof of database/supabase/002_demo_reset.sql on a throwaway local Postgres (skips when none runs).
// Applies a stand-in for the shared foundation, 001, demo_seed.sql and 002 (twice), plays with the demo, resets it,
// and checks the guard that keeps a pilot's data safe. Invented demo data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const asPg = process.getuid?.() === 0;
const psql = (db, sql) => {
  const args = ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', db];
  const [cmd, a] = asPg ? ['runuser', ['-u', 'postgres', '--', 'psql', ...args]] : ['psql', args];
  return execFileSync(cmd, a, { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } }).trim();
};
let pg = true; try { psql('postgres', 'select 1'); } catch { pg = false; }
const T = { skip: pg ? false : 'no local Postgres running' };
const file = (f) => readFileSync(new URL(`../database/supabase/${f}`, import.meta.url), 'utf8');
const err = (fn) => { try { fn(); return ''; } catch (e) { return String(e.stderr || e); } };
const STUB = `do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
end $$;
create schema if not exists apps_private; grant usage on schema apps_private to authenticated;
create table apps_private.test_roles (sub text, role text);
create or replace function apps_private.has_app_role(app text, roles text[]) returns boolean language sql stable security definer as
  $f$ select app = 'transport' and exists (select 1 from apps_private.test_roles r where r.sub = current_setting('request.jwt.claims', true)::jsonb->>'sub' and r.role = any(roles)) $f$;
grant execute on function apps_private.has_app_role(text, text[]) to authenticated;
insert into apps_private.test_roles values ('admin-1', 'admin'), ('server-1', 'server');`;
const asUser = (db, sub, sql) => psql(db, `begin; set local role authenticated; select set_config('request.jwt.claims', '{"role":"authenticated","sub":"${sub}"}', true); ${sql}; commit;`).split('\n').pop();

test('demo reset: puts the demo back, refuses non-admins, never runs on real data', T, () => {
  const db = 'tripdesk_reset_' + randomBytes(4).toString('hex');
  psql('postgres', `create database ${db}`);
  try {
    psql(db, STUB); psql(db, file('001_transport_tables.sql')); psql(db, file('demo_seed.sql'));
    psql(db, file('002_demo_reset.sql')); psql(db, file('002_demo_reset.sql')); psql(db, file('demo_seed.sql')); // all safe to re-run
    assert.equal(psql(db, 'select count(*) from public.transport_rides'), '6');
    // the demo is played with: a new trip, an extra event, a notice, a driver taken
    psql(db, `insert into public.transport_rides (id,user_id,pickup_address,destination_address,vehicle_type) values ('r-new','u-1','Demo Gate A','Demo Shaft 1','Sedan');
      insert into public.transport_ride_events (ride_id, actor_id, type) values ('r-new','u-1','requested');
      update public.transport_rides set status = 'approved' where id = 'demo-r-1';
      insert into public.transport_notices (user_id, ride_id, text) values ('u-1','r-new','Demo notice');
      update public.transport_drivers set is_available = false where id = 'd-1';
      insert into public.transport_sessions (id, uid, seen) values ('s1','u-1',1)`);
    assert.match(err(() => asUser(db, 'server-1', 'select public.transport_demo_reset()')), /not_allowed/, 'the app server account may not reset');
    assert.match(err(() => asUser(db, 'nobody', 'select public.transport_demo_reset()')), /not_allowed|permission denied/);
    const r = JSON.parse(asUser(db, 'admin-1', 'select public.transport_demo_reset()'));
    assert.deepEqual(r, { rides_removed: 7, rides_added: 6 });
    assert.equal(psql(db, "select string_agg(id || ':' || status, ',' order by id) from public.transport_rides"),
      'demo-r-1:pending,demo-r-2:approved,demo-r-3:in_progress,demo-r-4:completed,demo-r-5:rejected,demo-r-6:cancelled');
    assert.equal(psql(db, 'select count(*) from public.transport_ride_events'), '16');
    assert.equal(psql(db, 'select count(*) from public.transport_notices') + psql(db, 'select count(*) from public.transport_sessions'), '00');
    assert.equal(psql(db, 'select bool_and(is_available) from public.transport_drivers'), 't');
    assert.equal(psql(db, 'select count(*) from public.transport_users'), '6', 'people are kept');
    assert.equal(JSON.parse(psql(db, 'select public.transport_demo_reset()')).rides_added, 6, 'the owner (pg_cron) may reset');
    assert.equal(psql(db, "select string_agg(by_whom, ',' order by id) from public.transport_demo_reset_log"), 'admin,owner');
    // a pilot person with a real address: the reset refuses and changes nothing
    psql(db, "insert into public.transport_users (id, email, password_hash, user_type) values ('p-1','pilot.person@client.invalid','x','user')");
    assert.match(err(() => psql(db, 'select public.transport_demo_reset()')), /not_demo: 1 people/);
    assert.equal(psql(db, 'select count(*) from public.transport_rides'), '6');
  } finally { psql('postgres', `drop database if exists ${db}`); }
});
