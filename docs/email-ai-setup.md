# Email assistant setup

The Email page sends up to 10 messages to the `email-triage` Supabase Edge Function. It returns a job ID immediately, analyzes the page in a background task, and stores highlights in `public.email_ai_jobs`. The browser polls through the Next.js route. The Gemini key is never returned to the browser.

## Production secrets

1. In Supabase Dashboard, open **Edge Functions → Secrets** for project `jgtbsevtirelgkmzghwj` and set `GEMINI_API_KEY` to the same server-only value used in `frontend/.env.local`. The Next.js route passes `GEMMA_MODEL` to the function; it defaults to `gemini-3.5-flash-lite` when unset.
2. In Vercel, set `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the deployment. The Gemini value must match the Supabase secret. Redeploy Vercel after changing environment variables.
3. Keep both Gemini values out of source control and browser-prefixed environment variables.

The Edge Function rejects requests until its secret is set. Analysis starts only when a staff member selects **Analyze this page**; automatic background inbox monitoring is not yet enabled.

## Mailbox storage

Connected accounts live in Supabase (`mail_accounts`).

- **IMAP password** accounts (IONOS, cPanel, Microsoft 365, and similar): encrypted with `MAILBOX_SECRET`.
- **Gmail / Google Workspace**: prefer **Sign in with Google**. The refresh token is encrypted with `MAILBOX_SECRET` and InnSync reads mail over IMAP with XOAUTH2. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and register the callback URL `/api/email/google/callback`.

Do not keep mailbox passwords in `.data/mailbox.json`.
