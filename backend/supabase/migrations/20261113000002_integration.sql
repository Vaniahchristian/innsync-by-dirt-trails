-- InnSync integration layer for Supabase. Run after schema.sql (and seed.sql).
-- Adds: endpoints (systems to notify), outbox (reliable delivery queue), inbound_events (idempotency), room_types,
-- plus triggers so EVERY write (from the dashboard or any other system) fans out to subscribed endpoints.

create table if not exists endpoints (
  id uuid primary key default gen_random_uuid(),
  key text,                                   -- short id of the system, e.g. 'pms'; used to avoid echoing a change back to its source
  name text not null,
  url text not null check (url like 'https://%'),
  events text[] not null default '{}',
  secret text not null,                       -- HMAC signing secret, never returned to the browser
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists outbox (
  id bigint generated always as identity primary key,
  endpoint_id uuid references endpoints(id) on delete cascade,
  event_type text not null,
  payload jsonb not null,
  idempotency_key text not null,
  status text not null default 'pending' check (status in ('pending','retrying','delivered','failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (endpoint_id, idempotency_key)
);
create table if not exists inbound_events (
  idempotency_key text primary key,
  source text, type text,
  received_at timestamptz not null default now()
);
create table if not exists room_types (
  id text primary key, name text not null, total int not null, available int not null, rate bigint not null
);
insert into room_types values
 ('classic-room','Classic Room',8,5,120000),('classic-suite','Classic Suite',4,1,155000),
 ('classic-lake-suite','Classic Lake Suite',6,0,210000),('junior-lake-suite','Junior Lake Suite',6,0,220000)
on conflict (id) do nothing;

create or replace function fanout(evt text, data jsonb, idem text) returns void language plpgsql as $$
begin
  insert into outbox (endpoint_id, event_type, payload, idempotency_key)
  select e.id, evt,
         jsonb_build_object('id','evt_'||gen_random_uuid()::text,'type',evt,'created',now(),'source','innsync','data',data),
         idem
  from endpoints e where e.active and evt = any(e.events)
  on conflict do nothing;
end $$;

create or replace function trg_bookings() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform fanout('booking.created', jsonb_build_object('booking_id',new.id,'platform',new.platform,'guest',new.guest,'room',new.room,'status',new.status), 'booking.created:'||new.id);
  elsif new.status is distinct from old.status then
    perform fanout('booking.status_changed', jsonb_build_object('booking_id',new.id,'platform',new.platform,'from',old.status,'to',new.status),
                   'booking.status_changed:'||new.id||':'||new.status||':'||extract(epoch from now())::bigint);
  end if;
  return new;
end $$;
drop trigger if exists bookings_fanout on bookings;
create trigger bookings_fanout after insert or update on bookings for each row execute function trg_bookings();

create or replace function trg_messages() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    perform fanout('message.received', jsonb_build_object('message_id',new.id,'platform',new.platform,'subject',new.subject,'kind',new.kind), 'message.received:'||new.id);
  elsif new.thread is distinct from old.thread then
    perform fanout('message.replied', jsonb_build_object('message_id',new.id,'platform',new.platform,'booking_id',new.booking_id), 'message.replied:'||new.id||':'||jsonb_array_length(new.thread));
  end if;
  return new;
end $$;
drop trigger if exists messages_fanout on messages;
create trigger messages_fanout after insert or update on messages for each row execute function trg_messages();

create or replace function trg_rooms() returns trigger language plpgsql as $$
begin
  if new.available is distinct from old.available then
    perform fanout('availability.changed', jsonb_build_object('room',new.name,'available',new.available,'total',new.total),
                   'availability.changed:'||new.id||':'||new.available||':'||extract(epoch from now())::bigint);
  end if;
  return new;
end $$;
drop trigger if exists rooms_fanout on room_types;
create trigger rooms_fanout after update on room_types for each row execute function trg_rooms();

alter table endpoints enable row level security;
alter table outbox enable row level security;
alter table inbound_events enable row level security;
alter table room_types enable row level security;

-- PROTOTYPE ONLY policies. Replace with per-hotel policies tied to signed-in staff before real use.
create policy "prototype anon access" on endpoints for all to anon using (true) with check (true);
create policy "prototype anon access" on outbox for all to anon using (true) with check (true);
create policy "prototype anon access" on room_types for all to anon using (true) with check (true);
-- The browser may never read signing secrets back:
revoke select on endpoints from anon;
grant select (id, key, name, url, events, active, created_at) on endpoints to anon;
-- inbound_events has no anon policy: only the Edge Function (service role) touches it.

-- Deliver the queue every minute (enable the pg_cron and pg_net extensions, then):
-- select cron.schedule('innsync-dispatch','* * * * *',
--   $$ select net.http_post(url:='https://YOUR-PROJECT.supabase.co/functions/v1/dispatch-outbox',
--      headers:='{"Authorization":"Bearer YOUR_SERVICE_ROLE_KEY"}'::jsonb) $$);
