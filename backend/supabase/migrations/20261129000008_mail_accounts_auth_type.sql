alter table public.mail_accounts
  add column if not exists auth_type text not null default 'password'
    check (auth_type in ('password', 'google_oauth'));

comment on column public.mail_accounts.auth_type is 'password = IMAP username/password; google_oauth = Sign in with Google (XOAUTH2).';
comment on column public.mail_accounts.password_cipher is 'Encrypted IMAP password, or encrypted Google refresh token when auth_type is google_oauth.';
