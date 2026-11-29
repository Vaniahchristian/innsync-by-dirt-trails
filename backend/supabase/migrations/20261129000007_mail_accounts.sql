create table if not exists public.mail_accounts (
  id text primary key,
  method text not null default 'imap' check (method in ('imap', 'forwarder', 'workspace')),
  host text not null,
  port integer not null default 993 check (port > 0 and port < 65536),
  username text not null,
  password_cipher text not null default '',
  folder text not null default 'INBOX',
  webhook_secret text not null,
  ical_token text not null,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  constraint mail_accounts_username_unique unique (username)
);

create table if not exists public.mail_seen (
  dedupe_key text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.mail_inbound (
  id text primary key,
  source text not null check (source in ('imap', 'resend')),
  platform text not null,
  external_ref text not null,
  guest text not null,
  room text not null,
  check_in date not null,
  check_out date not null,
  kind text not null,
  status text not null default 'pending' check (status in ('pending', 'applied')),
  created_at timestamptz not null default now()
);

create table if not exists public.mail_stays (
  id text primary key,
  guest text not null,
  room text not null,
  check_in date not null,
  check_out date not null,
  status text not null,
  updated_at timestamptz not null default now()
);

create index if not exists mail_inbound_status_idx on public.mail_inbound (status, created_at desc);
create index if not exists mail_accounts_primary_idx on public.mail_accounts (is_primary) where is_primary;

alter table public.mail_accounts enable row level security;
alter table public.mail_seen enable row level security;
alter table public.mail_inbound enable row level security;
alter table public.mail_stays enable row level security;

create policy "prototype anon access" on public.mail_accounts for all to anon using (true) with check (true);
create policy "prototype anon access" on public.mail_seen for all to anon using (true) with check (true);
create policy "prototype anon access" on public.mail_inbound for all to anon using (true) with check (true);
create policy "prototype anon access" on public.mail_stays for all to anon using (true) with check (true);

grant select, insert, update, delete on public.mail_accounts to anon;
grant select, insert, update, delete on public.mail_seen to anon;
grant select, insert, update, delete on public.mail_inbound to anon;
grant select, insert, update, delete on public.mail_stays to anon;
