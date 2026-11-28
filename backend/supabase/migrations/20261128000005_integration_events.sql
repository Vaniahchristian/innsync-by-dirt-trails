-- One row per inbound integration event.
-- A booking is identified by hotel + platform + external reference + kind,
-- so the same reservation from Repull and from email is stored once.

create table if not exists integration_events (
  id bigint generated always as identity primary key,
  hotel_id text not null,
  source text not null check (source in ('repull', 'resend', 'imap', 'tripadvisor', 'website', 'walkin', 'ical')),
  platform text not null,
  external_ref text not null,
  event_id text not null,
  dedupe_key text not null unique,
  kind text not null,
  status text not null check (status in ('normalized', 'duplicate', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  error text,
  received_at timestamptz not null default now()
);

create index if not exists integration_events_hotel_received on integration_events (hotel_id, received_at desc);

alter table integration_events enable row level security;
-- No anon policy. The integration gateway writes this with the service role.
