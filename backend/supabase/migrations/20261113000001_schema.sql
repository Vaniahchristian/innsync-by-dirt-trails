-- InnSync by Dirt Trail: Supabase schema (prototype). Run in the Supabase SQL editor, then run seed.sql.
create table if not exists bookings (
  id text primary key,
  platform text not null,
  guest text not null,
  room text not null,
  check_in date not null,
  check_out date not null,
  guests int not null default 1,
  amount bigint not null,
  status text not null check (status in ('Pending','Confirmed','Checked In','Checked Out','Cancelled')),
  payment text not null default 'Unpaid',
  eta text,
  created_at timestamptz not null default now()
);
create table if not exists messages (
  id text primary key,
  platform text not null,
  booking_id text references bookings(id),
  kind text not null check (kind in ('u','c')),   -- u = urgent, c = consultation
  subject text not null,
  body text not null,
  status text not null default 'open' check (status in ('open','resolved')),
  assignee text default 'Unassigned',
  thread jsonb not null default '[]',
  received_at timestamptz not null default now()
);
create table if not exists activity (
  id bigint generated always as identity primary key,
  platform text not null,
  type text not null,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists bookings_platform_idx on bookings (platform, status);
create index if not exists messages_platform_idx on messages (platform, status);
create index if not exists activity_created_idx on activity (created_at desc);

alter table bookings enable row level security;
alter table messages enable row level security;
alter table activity enable row level security;

-- PROTOTYPE ONLY: lets the browser read and write with the public anon key.
-- Before real use, drop these and add per-hotel policies tied to signed-in staff (hotel_id + membership table).
create policy "prototype anon access" on bookings for all to anon using (true) with check (true);
create policy "prototype anon access" on messages for all to anon using (true) with check (true);
create policy "prototype anon access" on activity for all to anon using (true) with check (true);
