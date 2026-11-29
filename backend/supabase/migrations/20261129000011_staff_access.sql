create table if not exists public.staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.staff_users enable row level security;
create policy "staff can read own membership" on public.staff_users for select to authenticated using ((select auth.uid()) = user_id);
grant select on public.staff_users to authenticated;
