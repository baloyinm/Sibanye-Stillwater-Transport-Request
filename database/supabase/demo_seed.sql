-- DEMO DATA ONLY: invented people (example.test addresses), made-up places and trips. The hashes below are the OLD retired demo password; after seeding, set the current one with an update of password_hash (hash made by lib/auth_guard.mjs hashPassword) from the host DEMO_LOGIN_PASSWORD.
-- Hashes are the app's own scrypt-style hashes (lib/auth_guard.mjs). Safe to re-run (inserts skip rows that exist). Run by the project owner's SQL access, not from the app.
insert into public.transport_users (id, email, password_hash, user_type, phone) values
  ('u-1','requester1@example.test','scrypt$16384$8$1$iwgt8ADiTwOnZzPs3hYroQ==$QPzbXCjbgPK0Eo+umNrKOJriKng2TCJQady8hkpBupU=','user',null),
  ('u-2','requester2@example.test','scrypt$16384$8$1$ALAHEQOOEtCa5Nx/XCcH4Q==$Qq1QmZ042QaM4xAdMp8ZacQPI8CxYg27wLt5nmPjdHY=','user',null),
  ('a-1','admin@example.test','scrypt$16384$8$1$978/IPfloS5A/P/oi/uZnA==$eVv9LIS8yX2pohaiZ9Q9jQ/u+/2dC2XUZcwuLJgjkgU=','admin',null),
  ('s-1','supervisor@example.test','scrypt$16384$8$1$3d9+AGSZDPmimOg7+KnURw==$qD6wmDRhTjWDlLgd0factLcEWpm7b3jf5U0bQA4Hskc=','supervisor',null),
  ('d-1','driver1@example.test','scrypt$16384$8$1$7OEF6Opy+2vh6wh6lqAqNg==$rBq9ifUmbaRvtdy3+rQpU1YjAYmlLq4kPuPEA5n+JRI=','driver','+27000000021'),
  ('d-2','driver2@example.test','scrypt$16384$8$1$Vrc8siBfDeZU5j5BHIYJyQ==$VB+yvteTQrX20Lb0lovVSRUKgv1JFh2Dh68eRQ4RxtM=','driver',null)
on conflict (id) do nothing;
insert into public.transport_profiles (id, name, surname, z_number, mining_operation, specific_site, role) values
  ('u-1','Demo','Requester One','Z000001','Demo Operation','Demo Site','user'),
  ('u-2','Demo','Requester Two','Z000002','Demo Operation','Demo Site','user'),
  ('a-1','Demo','Controller','Z000010','Demo Operation','Demo Site','admin'),
  ('s-1','Demo','Supervisor','Z000011','Demo Operation','Demo Site','supervisor')
on conflict (id) do nothing;
insert into public.transport_drivers (id, name, surname, z_number, mining_operation, car_type, registration_number, is_available, current_latitude, current_longitude, location_at) values
  ('d-1','Demo','Driver One','Z000021','Demo Operation','Sedan','DEMO 001 GP',true,-26.5150,27.6050,now()),
  ('d-2','Demo','Driver Two','Z000022','Demo Operation','Minibus','DEMO 002 GP',true,-26.5300,27.5900,now())
on conflict (id) do nothing;
insert into public.transport_places (id, name, latitude, longitude, active) values
  ('gate','Demo Gate A',-26.5200,27.6100,true),('shaft','Demo Shaft 1',-26.5000,27.6500,true),
  ('hostel','Demo Hostel',-26.5400,27.5800,true),('depot','Demo Rotables Depot',-26.5100,27.6000,true)
on conflict (id) do nothing;
-- The demo trips as a function, so database/supabase/002_demo_reset.sql can put them back. Adds nothing if they exist.
create or replace function public.transport_demo_seed_rides() returns int
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.transport_rides where id like 'demo-r-%') then return 0; end if;
  insert into public.transport_rides (id,user_id,driver_id,pickup_address,pickup_latitude,pickup_longitude,destination_address,destination_latitude,destination_longitude,vehicle_type,status,distance_text,passenger_count,purpose,approved_by,approved_at,accepted_at,completed_at,cancelled_at,rejection_reason,created_at) values
   ('demo-r-1','u-1',null,'Demo Gate A',-26.52,27.61,'Demo Shaft 1',-26.50,27.65,'Minibus','pending','4.9 km (straight line)',6,'Demo: team to shaft',null,null,null,null,null,null,now()-interval '20 minutes'),
   ('demo-r-2','u-2',null,'Demo Rotables Depot',-26.51,27.60,'Demo Hostel',-26.54,27.58,'Bakkie','approved','4.0 km (straight line)',1,'Demo: parts to hostel store','a-1',now()-interval '10 minutes',null,null,null,null,now()-interval '1 hour'),
   ('demo-r-3','u-1','d-2','Demo Hostel',-26.54,27.58,'Demo Gate A',-26.52,27.61,'Minibus','in_progress','3.7 km (straight line)',4,'Demo: shift change','a-1',now()-interval '50 minutes',now()-interval '40 minutes',null,null,null,now()-interval '2 hours'),
   ('demo-r-4','u-2','d-1','Demo Gate A',-26.52,27.61,'Demo Depot',-26.51,27.60,'Sedan','completed','1.4 km (straight line)',1,'Demo: collect forms','a-1',now()-interval '1 day 3 hours',now()-interval '1 day 2 hours',now()-interval '1 day',null,null,now()-interval '1 day 4 hours'),
   ('demo-r-5','u-1',null,'Demo Shaft 1',-26.50,27.65,'Demo Hostel',-26.54,27.58,'Truck','rejected','6.5 km (straight line)',2,'Demo: example rejection',null,null,null,null,null,'Demo: no truck available that day',now()-interval '2 days'),
   ('demo-r-6','u-2',null,'Demo Gate A',-26.52,27.61,'Demo Shaft 1',-26.50,27.65,'Sedan','cancelled','4.9 km (straight line)',1,'Demo: example cancellation',null,null,null,null,now()-interval '3 days',null,now()-interval '3 days 1 hour');
  insert into public.transport_ride_events (ride_id, actor_id, type, note, at) values
   ('demo-r-1','u-1','requested',null,now()-interval '20 minutes'),
   ('demo-r-2','u-2','requested',null,now()-interval '1 hour'),('demo-r-2','a-1','approve',null,now()-interval '10 minutes'),
   ('demo-r-3','u-1','requested',null,now()-interval '2 hours'),('demo-r-3','a-1','approve',null,now()-interval '50 minutes'),('demo-r-3','a-1','assign','Demo Driver Two',now()-interval '40 minutes'),('demo-r-3','d-2','start',null,now()-interval '30 minutes'),
   ('demo-r-4','u-2','requested',null,now()-interval '1 day 4 hours'),('demo-r-4','a-1','approve',null,now()-interval '1 day 3 hours'),('demo-r-4','a-1','assign','Demo Driver One',now()-interval '1 day 2 hours'),('demo-r-4','d-1','start',null,now()-interval '1 day 1 hour'),('demo-r-4','d-1','complete',null,now()-interval '1 day'),
   ('demo-r-5','u-1','requested',null,now()-interval '2 days'),('demo-r-5','a-1','reject','Demo: no truck available that day',now()-interval '2 days'),
   ('demo-r-6','u-2','requested',null,now()-interval '3 days 1 hour'),('demo-r-6','u-2','cancel',null,now()-interval '3 days');
  return 6;
end $$;
revoke all on function public.transport_demo_seed_rides() from public, anon, authenticated;
select public.transport_demo_seed_rides();
