create table if not exists public.email_ai_jobs (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending' check (status in ('pending', 'complete', 'failed')),
  highlights jsonb not null default '[]'::jsonb,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists email_ai_jobs_created_at_idx on public.email_ai_jobs (created_at desc);
alter table public.email_ai_jobs enable row level security;
-- No browser policies: only the Edge Function's server-side client reads and writes jobs.
