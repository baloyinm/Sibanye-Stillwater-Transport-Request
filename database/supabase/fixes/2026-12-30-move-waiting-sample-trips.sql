-- REVIEWED, NOT APPLIED. Round 51 (29 Dec 2026). The owner runs this, after reading it, on jarvis-deck.
--
-- Why: three sample trips have been waiting since 2 and 8 Dec 2026 (read-only check, 29 Dec 2026), so the
-- controller's queue shows them as weeks overdue:
--   demo-r-2  approved, asked 2 Dec 2026 (sample person u-2)
--   demo-r-1  pending,  asked 2 Dec 2026 (sample person u-1)
--   3684792f-3bb6-4501-9a72-ad7aa32014c8  pending, asked 8 Dec 2026 (sample person u-1, a walk trip)
-- What it does: moves each trip's own times (asked, approved) and its timeline events and notices so the trip
-- reads as asked a few minutes ago. The order inside each trip is kept (every time of a trip moves by the
-- same amount). Nothing is deleted and no status changes. Only these three sample trips are touched.
-- Run after 2026-12-25-client-wording.sql and 2026-12-25-round38-trip-purposes.sql (they rename the purposes).
-- Safe to run again: it only moves a trip that is still open and was asked more than a day ago.

begin;

create temporary table r51_shift on commit drop as
select r.id,
       (now() - m.ago) - r.created_at as delta
  from public.transport_rides r
  join (values ('demo-r-2', interval '60 minutes'),
               ('demo-r-1', interval '25 minutes'),
               ('3684792f-3bb6-4501-9a72-ad7aa32014c8', interval '10 minutes')) as m(id, ago) on m.id = r.id
 where r.status in ('pending', 'approved')
   and r.created_at < now() - interval '1 day';

update public.transport_rides r
   set created_at  = r.created_at + s.delta,
       approved_at = r.approved_at + s.delta,
       scheduled_at = r.scheduled_at + s.delta
  from r51_shift s
 where s.id = r.id;

update public.transport_ride_events e
   set at = e.at + s.delta
  from r51_shift s
 where s.id = e.ride_id;

update public.transport_notices n
   set created_at = n.created_at + s.delta,
       read_at = n.read_at + s.delta
  from r51_shift s
 where s.id = n.ride_id;

-- Check: expect three rows, each asked within the last hour.
select id, status, created_at, approved_at
  from public.transport_rides
 where id in ('demo-r-2', 'demo-r-1', '3684792f-3bb6-4501-9a72-ad7aa32014c8')
 order by created_at;

commit;
