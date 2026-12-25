-- REVIEWED, NOT APPLIED. Round 38 (25 Dec 2026): TripDesk trip purposes that 2026-12-25-client-wording.sql does not cover.
-- Run AFTER 2026-12-25-client-wording.sql (that file renames the sample people, drivers, places and the story trips' purposes).
-- Checked by SELECT on 25 Dec 2026 (jarvis-deck, lwesdyqxsqjyeknsphfg): three more trips show internal words to a client:
--   7d692227-d985-491b-928b-00fd4ad91126  purpose "Demo: shift change run"
--   0d7f6824-f0aa-4430-8edf-c0d3819a6e5f  purpose "WALK-1202 reports proof"   (a test walk's trip)
--   3684792f-3bb6-4501-9a72-ad7aa32014c8  purpose "Showroom audit check"      (a test walk's trip)
-- Their addresses ("Demo Gate A" > "Demo Hostel") and event notes ("Demo Driver One/Two") are already covered by the round 37 file.
-- Ids and sign-in addresses do not change. Each update checks the old text, so a second run changes nothing.
-- Until this runs, the app already shows these words (src/sample-display.mjs); afterwards that code matches nothing.
begin;
update public.transport_rides set purpose = 'Shift change run'              where id = '7d692227-d985-491b-928b-00fd4ad91126' and purpose = 'Demo: shift change run';
update public.transport_rides set purpose = 'Reports for the hostel office' where id = '0d7f6824-f0aa-4430-8edf-c0d3819a6e5f' and purpose = 'WALK-1202 reports proof';
update public.transport_rides set purpose = 'Site visit'                    where id = '3684792f-3bb6-4501-9a72-ad7aa32014c8' and purpose = 'Showroom audit check';
-- Should return no rows afterwards (with the round 37 file applied too):
select id, purpose, pickup_address, destination_address from public.transport_rides
where purpose ~* 'demo|walk-|audit' or pickup_address ~* 'demo' or destination_address ~* 'demo';
commit;
