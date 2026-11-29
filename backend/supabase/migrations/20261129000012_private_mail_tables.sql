drop policy if exists "prototype anon access" on public.mail_accounts;
drop policy if exists "prototype anon access" on public.mail_seen;
drop policy if exists "prototype anon access" on public.mail_inbound;
drop policy if exists "prototype anon access" on public.mail_stays;
revoke all on public.mail_accounts, public.mail_seen, public.mail_inbound, public.mail_stays from anon, authenticated;
