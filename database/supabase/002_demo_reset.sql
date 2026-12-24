-- 002_demo_reset: put the hosted DEMO back to its starting trips (gap: no demo reset). WRITTEN 16 Dec 2026, NOT APPLIED.
-- Run after 001 and demo_seed.sql, by the project owner. Safe to re-run. Invented demo data only.
--
-- public.transport_demo_reset() removes every trip, trip event, notice, session and sign-in rate-limit row, makes both
-- demo drivers available again, then adds the six demo trips back (public.transport_demo_seed_rides from demo_seed.sql).
-- People, places and settings are kept.
--
-- Guard: it refuses to run while ANY person in transport_users has an address outside example.test, so it can never
-- empty a pilot or a client's data. Callers: the project owner (pg_cron or the SQL editor) or a 'transport' admin.
-- A nightly pg_cron line is at the end, COMMENTED OUT.

create table if not exists public.transport_demo_reset_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(), by_whom text not null,
  rides_removed int not null, rides_added int not null
);
alter table public.transport_demo_reset_log enable row level security;
revoke all on public.transport_demo_reset_log from public, anon, authenticated; -- no policy: owner only

create or replace function public.transport_demo_reset() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  claims jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
  who text; real_people int; removed int; added int;
begin
  if claims = '{}'::jsonb and session_user in ('postgres', 'supabase_admin') then who := 'owner';
  elsif claims->>'role' = 'authenticated' and apps_private.has_app_role('transport', array['admin']) then who := 'admin';
  else raise exception 'not_allowed: only the project owner or a transport admin may reset the demo' using errcode = '42501';
  end if;
  select count(*) into real_people from public.transport_users where email !~* '@example\.test$';
  if real_people > 0 then
    raise exception 'not_demo: % people with real addresses are in transport_users; the reset is for the demo only', real_people
      using errcode = '55000';
  end if;
  delete from public.transport_ride_events;
  delete from public.transport_notices;
  delete from public.transport_rides;
  get diagnostics removed = row_count;
  delete from public.transport_sessions;
  delete from public.transport_auth_rate_limits;
  update public.transport_drivers set is_available = true where id in ('d-1', 'd-2');
  added := public.transport_demo_seed_rides();
  insert into public.transport_demo_reset_log (by_whom, rides_removed, rides_added) values (who, removed, added);
  return jsonb_build_object('rides_removed', removed, 'rides_added', added);
end $$;
revoke all on function public.transport_demo_reset() from public, anon, authenticated;
grant execute on function public.transport_demo_reset() to authenticated;

-- ---------- nightly reset (COMMENTED OUT on purpose) ----------
-- 00:00 UTC is 02:00 SAST. Run as the project owner once the demo is the only data in these tables.
-- select cron.schedule('transport-demo-reset', '0 0 * * *', $job$select public.transport_demo_reset()$job$)
-- where not exists (select 1 from cron.job where jobname = 'transport-demo-reset');
