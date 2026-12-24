-- 004_one_busy_trip_per_driver: a driver can hold only one live trip (offered, assigned or on the way) at a time.
-- WRITTEN 17 Dec 2026, NOT APPLIED. Run after 001, by the project owner. Safe to re-run. No data is added or changed.
--
-- Why: the app checks "is this driver free?" and then assigns, in two separate calls to the database. Two controllers
-- assigning the same driver to two trips at the same moment could both pass the check. This index makes the database
-- refuse the second one (error 23505, HTTP 409 through PostgREST), which src/supabase-store.mjs answers as "That driver is
-- not free". The MariaDB store already locks the driver row (SELECT ... FOR UPDATE), so it needs no change.
-- Same pattern as data/dispatch-request-schema ("one active job per provider", a partial unique index).
--
-- Before applying: this must return no rows, or the index cannot be built (a read-only check on 17 Dec 2026 found none):
--   select driver_id, count(*) from public.transport_rides
--   where driver_id is not null and status in ('offered','assigned','in_progress') group by driver_id having count(*) > 1;
create unique index if not exists transport_rides_one_busy_trip_per_driver
  on public.transport_rides (driver_id)
  where driver_id is not null and status in ('offered', 'assigned', 'in_progress');
