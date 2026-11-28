-- InnSync inventory engine: one list of rooms, double-booking prevention, channel sync queue, reconciliation, booking engines.
-- Run after the first three migrations. Prototype security rules at the end must be replaced before real use.

create extension if not exists btree_gist;

-- 1. Individual rooms -------------------------------------------------------------------------------------------
create table if not exists room_units (
  id text primary key,                 -- e.g. CR-101
  room_type text not null              -- must match room_types.name
);
insert into room_units (id, room_type)
select p || '-' || (s + g), t
from (values ('Classic Room','CR',101,8),('Classic Suite','CS',201,4),('Classic Lake Suite','LS',301,6),('Junior Lake Suite','JL',401,6)) v(t,p,s,n),
     generate_series(0, v.n - 1) g
on conflict (id) do nothing;

-- room_types keeps names and rates. Availability is no longer stored; it is derived from bookings (see room_availability).
drop trigger if exists rooms_fanout on room_types;
drop function if exists trg_rooms();
alter table room_types drop column if exists available;

-- 2. Bookings are assigned a specific room, and two active bookings can never share a room on the same night ------
alter table bookings add column if not exists room_unit text references room_units(id);
alter table bookings add column if not exists guest_phone text;
alter table bookings add column if not exists guest_email text;
alter table bookings add constraint bookings_platform_check
  check (platform in ('Booking.com','Expedia','Rasaven','Trip.com','Website','Walk-in')) not valid;   -- applies to new rows only
alter table bookings add constraint no_double_booking
  exclude using gist (room_unit with =, daterange(check_in, check_out, '[)') with &&)
  where (status <> 'Cancelled' and room_unit is not null);

create sequence if not exists booking_seq start 3000;
create or replace function channel_prefix(p text) returns text language sql immutable as $$
  select case p when 'Booking.com' then 'BDC' when 'Expedia' then 'EXP' when 'Rasaven' then 'RSV'
                when 'Trip.com' then 'TRP' when 'Website' then 'WEB' when 'Walk-in' then 'WLK' else 'OTH' end $$;

-- THE one way to create a booking. OTAs (through inbound-webhook), the website widget and the front desk all call it.
-- It locks the room type, picks a free room, or fails with HTTP 409 (no_availability). Nothing is ever oversold.
create or replace function create_booking(
  p_platform text, p_guest text, p_room text, p_check_in date, p_check_out date,
  p_guests int default 1, p_payment text default 'Unpaid', p_status text default 'Confirmed',
  p_amount bigint default null, p_phone text default null, p_email text default null)
returns bookings language plpgsql as $$
declare u text; r bookings; v_rate bigint;
begin
  if p_check_out <= p_check_in then raise exception 'invalid_dates' using errcode = '22023'; end if;
  select rt.rate into v_rate from room_types rt where rt.name = p_room;
  if v_rate is null then raise exception 'unknown_room_type' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('inventory:' || p_room));
  select ru.id into u from room_units ru
   where ru.room_type = p_room
     and not exists (select 1 from bookings b
                      where b.room_unit = ru.id and b.status <> 'Cancelled'
                        and daterange(b.check_in, b.check_out, '[)') && daterange(p_check_in, p_check_out, '[)'))
   order by ru.id limit 1;
  if u is null then raise exception 'no_availability' using errcode = 'PT409'; end if;   -- PostgREST turns PT409 into HTTP 409
  insert into bookings (id, platform, guest, room, room_unit, check_in, check_out, guests, amount, status, payment, eta, guest_phone, guest_email)
  values (channel_prefix(p_platform) || '-' || nextval('booking_seq'), p_platform, p_guest, p_room, u, p_check_in, p_check_out, p_guests,
          coalesce(p_amount, v_rate * (p_check_out - p_check_in)), p_status, p_payment, '15:00', p_phone, p_email)
  returning * into r;
  return r;
end $$;

-- 3. Availability, derived from bookings (next 60 days) ----------------------------------------------------------------
create or replace view room_availability as
select ru.room_type, d::date as day,
       count(*)::int as total,
       count(*) filter (where b.id is not null)::int as booked,
       count(*) filter (where b.id is null)::int as available
from room_units ru
cross join generate_series(current_date, current_date + 60, interval '1 day') d
left join bookings b on b.room_unit = ru.id and b.status <> 'Cancelled' and d::date >= b.check_in and d::date < b.check_out
group by ru.room_type, d::date;

create or replace function availability_range(p_from date, p_to date)
returns table (room_type text, total int, available int, rate bigint) language sql stable as $$
  select ra.room_type, max(ra.total)::int, min(ra.available)::int, (select rt.rate from room_types rt where rt.name = ra.room_type)
  from room_availability ra where ra.day >= p_from and ra.day < p_to group by ra.room_type
$$;

-- 4. Channels, sync queue and what each channel last reported --------------------------------------------------------
create table if not exists channels (
  id text primary key,                                  -- same text as bookings.platform
  kind text not null check (kind in ('ota','website','walk-in')),
  connected boolean not null default true,
  last_synced timestamptz
);
insert into channels (id, kind) values ('Booking.com','ota'),('Expedia','ota'),('Rasaven','ota'),('Trip.com','ota'),('Website','website'),('Walk-in','walk-in')
on conflict (id) do nothing;

create table if not exists sync_jobs (
  id bigint generated always as identity primary key,
  channel text not null references channels(id),
  room_type text not null,
  start_date date not null,
  end_date date not null,
  reason text,
  status text not null default 'pending' check (status in ('pending','retrying','done','failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists sync_jobs_pending_idx on sync_jobs (status, next_attempt_at);

create table if not exists channel_inventory (          -- what each channel last confirmed; written by channel-sync-worker
  channel text not null references channels(id),
  room_type text not null,
  day date not null,
  available int not null,
  reported_at timestamptz not null default now(),
  primary key (channel, room_type, day)
);
create or replace view reconciliation_drift as
select ci.channel, ci.room_type, ci.day, ci.available as channel_available, ra.available as innsync_available,
       case when ci.available > ra.available then 'overbooking risk' else 'lost sales' end as risk
from channel_inventory ci join room_availability ra on ra.room_type = ci.room_type and ra.day = ci.day
where ci.available <> ra.available;

-- Every booking change queues an availability push to every other connected OTA, and notifies webhook subscribers.
create or replace function trg_enqueue_sync() returns trigger language plpgsql as $$
declare s date := new.check_in; e date := new.check_out; c record;
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status and new.check_in is not distinct from old.check_in
       and new.check_out is not distinct from old.check_out and new.room is not distinct from old.room then return new; end if;
    s := least(s, old.check_in); e := greatest(e, old.check_out);
  end if;
  for c in select id from channels where connected and kind = 'ota' and id <> new.platform loop
    insert into sync_jobs (channel, room_type, start_date, end_date, reason)
    values (c.id, new.room, s, e, tg_op || ' ' || new.id || ' (' || new.platform || ')');
  end loop;
  perform fanout('availability.changed', jsonb_build_object('room_type', new.room, 'start', s, 'end', e),
                 'availability.changed:' || new.id || ':' || new.status || ':' || extract(epoch from now())::bigint);
  return new;
end $$;
drop trigger if exists bookings_enqueue_sync on bookings;
create trigger bookings_enqueue_sync after insert or update on bookings for each row execute function trg_enqueue_sync();

-- 5. Website booking engines ---------------------------------------------------------------------------------------
create table if not exists booking_engines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  url text not null,
  method text not null check (method in ('widget','webhook','api')),
  secret text,                                           -- webhook signing secret, never readable from the browser
  created_at timestamptz not null default now()
);

-- 6. Security: PROTOTYPE ONLY policies, replace with per-hotel rules before real use -------------------------------------
alter table room_units enable row level security;
alter table channels enable row level security;
alter table sync_jobs enable row level security;
alter table channel_inventory enable row level security;
alter table booking_engines enable row level security;
create policy "prototype anon access" on room_units for all to anon using (true) with check (true);
create policy "prototype anon access" on channels for all to anon using (true) with check (true);
create policy "prototype anon access" on sync_jobs for all to anon using (true) with check (true);
create policy "prototype anon access" on channel_inventory for all to anon using (true) with check (true);
create policy "prototype anon access" on booking_engines for all to anon using (true) with check (true);
revoke select on booking_engines from anon;
grant select (id, name, url, method, created_at) on booking_engines to anon;

-- 7. Run the sync worker every minute (enable pg_cron and pg_net, then replace the project URL and key):
-- select cron.schedule('innsync-channel-sync','* * * * *',
--   $$ select net.http_post(url:='https://YOUR-PROJECT.supabase.co/functions/v1/channel-sync-worker',
--      headers:='{"Authorization":"Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb) $$);
