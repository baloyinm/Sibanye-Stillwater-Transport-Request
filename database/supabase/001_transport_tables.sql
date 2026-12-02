-- Transport Hub on the shared Supabase project (jarvis-deck): tables public.transport_* (app slug 'transport', see apps_registry).
-- The Node app is a trusted server: it signs in to Supabase Auth as ONE server account that holds role 'server' for app 'transport'
-- (public.apps_user_roles) and talks to the tables through that session. No service-role key is used. RLS is on for every table,
-- nothing is open to anon, and a person with no 'transport' role sees nothing. Role 'admin' may read (not write) for support.
-- Safe to re-run.
create table if not exists public.transport_users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  user_type text not null check (user_type in ('user','driver','admin','supervisor')),
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.transport_profiles (
  id text primary key references public.transport_users(id) on delete cascade,
  name text not null, surname text, z_number text unique, mining_operation text, specific_site text,
  role text default 'user', avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.transport_drivers (
  id text primary key references public.transport_users(id) on delete cascade,
  name text not null, surname text, z_number text unique, mining_operation text, car_type text,
  registration_number text, is_available boolean not null default false,
  current_latitude double precision, current_longitude double precision, location_at timestamptz, avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.transport_rides (
  id text primary key,
  user_id text not null references public.transport_profiles(id),
  driver_id text references public.transport_drivers(id),
  pickup_latitude double precision, pickup_longitude double precision, pickup_address text,
  destination_latitude double precision, destination_longitude double precision, destination_address text,
  vehicle_type text not null,
  status text not null default 'pending' check (status in ('pending','endorsed','approved','rejected','offered','assigned','in_progress','completed','cancelled')),
  distance_text text, duration_text text, scheduled_at timestamptz, scheduled_status text, rejection_reason text,
  passenger_count int default 1, purpose text,
  approved_by text references public.transport_users(id), approved_at timestamptz,
  cost_centre text, kind text not null default 'people', items text,
  created_at timestamptz not null default now(), accepted_at timestamptz, completed_at timestamptz, cancelled_at timestamptz
);
create index if not exists transport_rides_status_idx on public.transport_rides (status);
create index if not exists transport_rides_user_idx on public.transport_rides (user_id);
create index if not exists transport_rides_driver_idx on public.transport_rides (driver_id);
create index if not exists transport_rides_approved_by_idx on public.transport_rides (approved_by);
create table if not exists public.transport_ride_events (
  id bigint generated always as identity primary key,
  ride_id text not null references public.transport_rides(id),
  actor_id text not null references public.transport_users(id),
  type text not null, note text, at timestamptz not null default now()
);
create index if not exists transport_ride_events_ride_idx on public.transport_ride_events (ride_id, at);
create index if not exists transport_ride_events_actor_idx on public.transport_ride_events (actor_id);
create table if not exists public.transport_auth_rate_limits (
  id bigint generated always as identity primary key, rl_key text not null, at_sec bigint not null
);
create index if not exists transport_rl_idx on public.transport_auth_rate_limits (rl_key, at_sec);
create table if not exists public.transport_places (
  id text primary key, name text not null, latitude double precision not null, longitude double precision not null, active boolean not null default true
);
create table if not exists public.transport_notices (
  id bigint generated always as identity primary key,
  user_id text not null references public.transport_users(id),
  ride_id text, text text not null, created_at timestamptz not null default now(), read_at timestamptz
);
create index if not exists transport_notices_user_idx on public.transport_notices (user_id, read_at);
create table if not exists public.transport_sessions (
  id text primary key, uid text, seen bigint not null
);

do $$
declare t text;
begin
  foreach t in array array['transport_users','transport_profiles','transport_drivers','transport_rides','transport_ride_events','transport_auth_rate_limits','transport_places','transport_notices','transport_sessions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    if not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t || '_server') then
      execute format('create policy %I on public.%I for all to authenticated using (apps_private.has_app_role(''transport'', array[''server''])) with check (apps_private.has_app_role(''transport'', array[''server'']))', t || '_server', t);
    end if;
    if t not in ('transport_users','transport_sessions','transport_auth_rate_limits')
       and not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname=t || '_admin_read') then
      execute format('create policy %I on public.%I for select to authenticated using (apps_private.has_app_role(''transport'', array[''admin'']))', t || '_admin_read', t);
    end if;
  end loop;
end $$;
do $$
declare t text; sq text;
begin
  foreach t in array array['transport_ride_events','transport_auth_rate_limits','transport_notices'] loop
    sq := pg_get_serial_sequence('public.' || t, 'id');
    if sq is not null then execute format('grant usage, select on sequence %s to authenticated', sq); end if;
  end loop;
end $$;
-- Applied through the project's migration tool; anon grants removed afterwards:
revoke all on table public.transport_users, public.transport_profiles, public.transport_drivers, public.transport_rides, public.transport_ride_events, public.transport_auth_rate_limits, public.transport_places, public.transport_notices, public.transport_sessions from anon;
