-- REVIEWED, NOT APPLIED. TripDesk (transport_ tables, shared jarvis-deck project). Round 52, 31 Dec 2026.
-- Why: every trip list and report sorts trips by created_at (newest first) and reports filter on a created_at range,
-- but a read-only check of the live catalogue (31 Dec) shows no index on transport_rides.created_at. The retention run
-- (scripts/retention.mjs) now reads trips created before its cut-off, which uses the same index.
-- Also: notices are listed newest first per person (order=id.desc), which the (user_id, read_at) index does not cover.
-- Safe to run twice (if not exists). Changes no data. The owner runs it in the Supabase SQL Editor after reading it.
begin;
create index if not exists transport_rides_created_idx on public.transport_rides (created_at desc, id desc);
create index if not exists transport_rides_user_created_idx on public.transport_rides (user_id, created_at desc);
create index if not exists transport_rides_driver_created_idx on public.transport_rides (driver_id, created_at desc);
create index if not exists transport_notices_user_recent_idx on public.transport_notices (user_id, id desc);
commit;
