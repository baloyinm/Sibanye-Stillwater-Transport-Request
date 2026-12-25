-- REVIEWED, NOT APPLIED. Round 37 (25 Dec 2026): TripDesk sample people, places and trips in client words.
-- The code and database/supabase/demo_seed.sql already use these names. This file brings the rows that are already in the shared
-- database in line: sample ids only (u-1, u-2, a-1, s-1, d-1, d-2, the four places, demo-r-* trips), each update checks the old text,
-- so a second run changes nothing. Sign-in addresses and ids are NOT changed (one-tap sign-in keeps working). The owner runs it when he chooses.
begin;
update public.transport_profiles set name = 'Thabo', surname = 'Mokoena', mining_operation = 'Marula Mine', specific_site = 'Main site' where id = 'u-1' and name = 'Demo';
update public.transport_profiles set name = 'Palesa', surname = 'Nkosi', mining_operation = 'Marula Mine', specific_site = 'Main site' where id = 'u-2' and name = 'Demo';
update public.transport_profiles set name = 'Johan', surname = 'van Wyk', mining_operation = 'Marula Mine', specific_site = 'Main site' where id = 'a-1' and name = 'Demo';
update public.transport_profiles set name = 'Refilwe', surname = 'Molefe', mining_operation = 'Marula Mine', specific_site = 'Main site' where id = 's-1' and name = 'Demo';
update public.transport_drivers set name = 'Sizwe', surname = 'Ndlovu', mining_operation = 'Marula Mine', registration_number = 'TDK 001 GP' where id = 'd-1' and name = 'Demo' and registration_number = 'DEMO 001 GP';
update public.transport_drivers set name = 'Kagiso', surname = 'Sithole', mining_operation = 'Marula Mine', registration_number = 'TDK 002 GP' where id = 'd-2' and name = 'Demo' and registration_number = 'DEMO 002 GP';
update public.transport_places set name = 'Main gate' where id = 'gate' and name = 'Demo Gate A';
update public.transport_places set name = 'Shaft 1' where id = 'shaft' and name = 'Demo Shaft 1';
update public.transport_places set name = 'Hostel' where id = 'hostel' and name = 'Demo Hostel';
update public.transport_places set name = 'Rotables depot' where id = 'depot' and name = 'Demo Rotables Depot';
update public.transport_rides set pickup_address = 'Main gate' where pickup_address = 'Demo Gate A';
update public.transport_rides set destination_address = 'Main gate' where destination_address = 'Demo Gate A';
update public.transport_rides set pickup_address = 'Shaft 1' where pickup_address = 'Demo Shaft 1';
update public.transport_rides set destination_address = 'Shaft 1' where destination_address = 'Demo Shaft 1';
update public.transport_rides set pickup_address = 'Hostel' where pickup_address = 'Demo Hostel';
update public.transport_rides set destination_address = 'Hostel' where destination_address = 'Demo Hostel';
update public.transport_rides set pickup_address = 'Rotables depot' where pickup_address = 'Demo Rotables Depot';
update public.transport_rides set destination_address = 'Rotables depot' where destination_address = 'Demo Rotables Depot';
update public.transport_rides set pickup_address = 'Depot' where pickup_address = 'Demo Depot';
update public.transport_rides set destination_address = 'Depot' where destination_address = 'Demo Depot';
update public.transport_rides set purpose = 'Team to shaft' where purpose = 'Demo: team to shaft';
update public.transport_rides set purpose = 'Parts to hostel store' where purpose = 'Demo: parts to hostel store';
update public.transport_rides set purpose = 'Shift change' where purpose = 'Demo: shift change';
update public.transport_rides set purpose = 'Collect forms' where purpose = 'Demo: collect forms';
update public.transport_rides set purpose = 'Team to shaft for the inspection' where purpose = 'Demo: example rejection';
update public.transport_rides set purpose = 'Collect a visitor' where purpose = 'Demo: example cancellation';
update public.transport_rides set rejection_reason = 'No truck available that day' where rejection_reason = 'Demo: no truck available that day';
update public.transport_ride_events set note = 'Sizwe Ndlovu' where note = 'Demo Driver One';
update public.transport_ride_events set note = 'Kagiso Sithole' where note = 'Demo Driver Two';
update public.transport_ride_events set note = 'No truck available that day' where note = 'Demo: no truck available that day';
update public.transport_notices set text = replace(text, 'Demo Requester One', 'Thabo Mokoena') where text like '%Demo Requester One%';
update public.transport_notices set text = replace(text, 'Demo Requester Two', 'Palesa Nkosi') where text like '%Demo Requester Two%';
update public.transport_notices set text = replace(text, 'Demo Controller', 'Johan van Wyk') where text like '%Demo Controller%';
update public.transport_notices set text = replace(text, 'Demo Supervisor', 'Refilwe Molefe') where text like '%Demo Supervisor%';
update public.transport_notices set text = replace(text, 'Demo Driver One', 'Sizwe Ndlovu') where text like '%Demo Driver One%';
update public.transport_notices set text = replace(text, 'Demo Driver Two', 'Kagiso Sithole') where text like '%Demo Driver Two%';
update public.transport_notices set text = replace(text, 'Demo Gate A', 'Main gate') where text like '%Demo Gate A%';
update public.transport_notices set text = replace(text, 'Demo Shaft 1', 'Shaft 1') where text like '%Demo Shaft 1%';
update public.transport_notices set text = replace(text, 'Demo Hostel', 'Hostel') where text like '%Demo Hostel%';
update public.transport_notices set text = replace(text, 'Demo Rotables Depot', 'Rotables depot') where text like '%Demo Rotables Depot%';
-- The reset function (database/supabase/002_demo_reset.sql) puts the sample trips back with the new words:
-- The demo trips as a function, so database/supabase/002_demo_reset.sql can put them back. Adds nothing if they exist.
create or replace function public.transport_demo_seed_rides() returns int
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.transport_rides where id like 'demo-r-%') then return 0; end if;
  insert into public.transport_rides (id,user_id,driver_id,pickup_address,pickup_latitude,pickup_longitude,destination_address,destination_latitude,destination_longitude,vehicle_type,status,distance_text,passenger_count,purpose,approved_by,approved_at,accepted_at,completed_at,cancelled_at,rejection_reason,created_at) values
   ('demo-r-1','u-1',null,'Main gate',-26.52,27.61,'Shaft 1',-26.50,27.65,'Minibus','pending','4.9 km (straight line)',6,'Team to shaft',null,null,null,null,null,null,now()-interval '20 minutes'),
   ('demo-r-2','u-2',null,'Rotables depot',-26.51,27.60,'Hostel',-26.54,27.58,'Bakkie','approved','4.0 km (straight line)',1,'Parts to hostel store','a-1',now()-interval '10 minutes',null,null,null,null,now()-interval '1 hour'),
   ('demo-r-3','u-1','d-2','Hostel',-26.54,27.58,'Main gate',-26.52,27.61,'Minibus','in_progress','3.7 km (straight line)',4,'Shift change','a-1',now()-interval '50 minutes',now()-interval '40 minutes',null,null,null,now()-interval '2 hours'),
   ('demo-r-4','u-2','d-1','Main gate',-26.52,27.61,'Depot',-26.51,27.60,'Sedan','completed','1.4 km (straight line)',1,'Collect forms','a-1',now()-interval '1 day 3 hours',now()-interval '1 day 2 hours',now()-interval '1 day',null,null,now()-interval '1 day 4 hours'),
   ('demo-r-5','u-1',null,'Shaft 1',-26.50,27.65,'Hostel',-26.54,27.58,'Truck','rejected','6.5 km (straight line)',2,'Team to shaft for the inspection',null,null,null,null,null,'No truck available that day',now()-interval '2 days'),
   ('demo-r-6','u-2',null,'Main gate',-26.52,27.61,'Shaft 1',-26.50,27.65,'Sedan','cancelled','4.9 km (straight line)',1,'Collect a visitor',null,null,null,null,now()-interval '3 days',null,now()-interval '3 days 1 hour');
  insert into public.transport_ride_events (ride_id, actor_id, type, note, at) values
   ('demo-r-1','u-1','requested',null,now()-interval '20 minutes'),
   ('demo-r-2','u-2','requested',null,now()-interval '1 hour'),('demo-r-2','a-1','approve',null,now()-interval '10 minutes'),
   ('demo-r-3','u-1','requested',null,now()-interval '2 hours'),('demo-r-3','a-1','approve',null,now()-interval '50 minutes'),('demo-r-3','a-1','assign','Kagiso Sithole',now()-interval '40 minutes'),('demo-r-3','d-2','start',null,now()-interval '30 minutes'),
   ('demo-r-4','u-2','requested',null,now()-interval '1 day 4 hours'),('demo-r-4','a-1','approve',null,now()-interval '1 day 3 hours'),('demo-r-4','a-1','assign','Sizwe Ndlovu',now()-interval '1 day 2 hours'),('demo-r-4','d-1','start',null,now()-interval '1 day 1 hour'),('demo-r-4','d-1','complete',null,now()-interval '1 day'),
   ('demo-r-5','u-1','requested',null,now()-interval '2 days'),('demo-r-5','a-1','reject','No truck available that day',now()-interval '2 days'),
   ('demo-r-6','u-2','requested',null,now()-interval '3 days 1 hour'),('demo-r-6','u-2','cancel',null,now()-interval '3 days');
  return 6;
end $$;
revoke all on function public.transport_demo_seed_rides() from public, anon, authenticated;
commit;
