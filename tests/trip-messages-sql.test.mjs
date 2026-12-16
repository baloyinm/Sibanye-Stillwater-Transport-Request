// Real-database proof of database/supabase/003_trip_messages.sql on a throwaway local Postgres (skips when none runs).
// Applies a stand-in for the shared foundation, 001, demo_seed.sql, 002 and 003 (twice), then checks who may read and write
// trip messages, the length check, and that the demo reset clears them. Invented demo data only.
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

test('003 trip messages: server writes, admin reads, nobody else; empty refused; demo reset clears them', T, () => {
  const db = 'tripdesk_msgs_' + randomBytes(4).toString('hex');
  psql('postgres', `create database ${db}`);
  try {
    psql(db, STUB); psql(db, file('001_transport_tables.sql')); psql(db, file('demo_seed.sql')); psql(db, file('002_demo_reset.sql'));
    psql(db, file('003_trip_messages.sql')); psql(db, file('003_trip_messages.sql')); // safe to re-run
    assert.equal(psql(db, "select count(*) from pg_policies where tablename = 'transport_trip_messages'"), '2');
    assert.equal(psql(db, "select relrowsecurity from pg_class where relname = 'transport_trip_messages'"), 't');
    assert.equal(asUser(db, 'server-1', "insert into public.transport_trip_messages (ride_id, author_id, text) values ('demo-r-1','u-1','Two bags as well.') returning id"), '1');
    asUser(db, 'server-1', "insert into public.transport_trip_messages (ride_id, author_id, text) values ('demo-r-1','a-1','Noted.')");
    assert.equal(asUser(db, 'admin-1', 'select count(*) from public.transport_trip_messages'), '2', 'admin may read for support');
    assert.match(err(() => asUser(db, 'admin-1', "insert into public.transport_trip_messages (ride_id, author_id, text) values ('demo-r-1','a-1','x')")), /row-level security/);
    assert.equal(asUser(db, 'nobody', 'select count(*) from public.transport_trip_messages'), '0', 'no transport role: sees nothing');
    assert.match(err(() => psql(db, "begin; set local role anon; select count(*) from public.transport_trip_messages; commit;")), /permission denied/);
    assert.match(err(() => asUser(db, 'server-1', "insert into public.transport_trip_messages (ride_id, author_id, text) values ('demo-r-1','u-1','')")), /check constraint/);
    assert.match(err(() => asUser(db, 'server-1', "insert into public.transport_trip_messages (ride_id, author_id, text) values ('no-such-trip','u-1','hi')")), /foreign key/);
    asUser(db, 'admin-1', 'select public.transport_demo_reset()');
    assert.equal(psql(db, 'select count(*) from public.transport_trip_messages'), '0', 'the demo reset clears trip messages with their trips');
  } finally { psql('postgres', `drop database if exists ${db}`); }
});
