alter table public.email_ai_jobs add column if not exists account_id text;
alter table public.email_ai_jobs add column if not exists page integer not null default 1;
create index if not exists email_ai_jobs_account_created_idx on public.email_ai_jobs (account_id, created_at desc);
