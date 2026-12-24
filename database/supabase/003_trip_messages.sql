-- 003_trip_messages: a short message thread on each trip (gap: messaging). WRITTEN 16 Dec 2026, NOT APPLIED.
-- Run after 001 (and 002 if used), by the project owner. Safe to re-run. No data is added.
--
-- public.transport_trip_messages holds what the people on a trip write to each other inside the app (requester, controller,
-- supervisor, assigned driver). The app decides who may read and write; the database lets only the app's server account in
-- (role 'server' for app 'transport'), and a 'transport' admin may read for support, the same as every other transport_* table.
-- Rows go with their trip (on delete cascade), so the demo reset in 002 clears them without a change. Retention blanks the
-- text to '[removed]' together with the trip's addresses (scripts/retention.mjs).
create table if not exists public.transport_trip_messages (
  id bigint generated always as identity primary key,
  ride_id text not null references public.transport_rides(id) on delete cascade,
  author_id text not null references public.transport_users(id),
  text text not null check (char_length(text) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists transport_trip_messages_ride_idx on public.transport_trip_messages (ride_id, id);
alter table public.transport_trip_messages enable row level security;
grant select, insert, update, delete on table public.transport_trip_messages to authenticated;
do $$
declare sq text;
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='transport_trip_messages' and policyname='transport_trip_messages_server') then
    create policy transport_trip_messages_server on public.transport_trip_messages for all to authenticated
      using (apps_private.has_app_role('transport', array['server'])) with check (apps_private.has_app_role('transport', array['server']));
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='transport_trip_messages' and policyname='transport_trip_messages_admin_read') then
    create policy transport_trip_messages_admin_read on public.transport_trip_messages for select to authenticated
      using (apps_private.has_app_role('transport', array['admin']));
  end if;
  sq := pg_get_serial_sequence('public.transport_trip_messages', 'id');
  if sq is not null then execute format('grant usage, select on sequence %s to authenticated', sq); end if;
end $$;
revoke all on table public.transport_trip_messages from anon;
