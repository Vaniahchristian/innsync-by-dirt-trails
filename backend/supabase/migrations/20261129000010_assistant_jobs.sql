create table if not exists public.assistant_jobs (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'complete', 'failed')),
  answer text,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists assistant_jobs_created_idx on public.assistant_jobs (created_at desc);
alter table public.assistant_jobs enable row level security;
-- Only the Edge Function service client reads or writes assistant jobs.
