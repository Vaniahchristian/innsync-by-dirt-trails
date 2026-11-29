# InnSync assistant rollout

## 1. Connection surface

Show Repull-supported providers (Airbnb, Booking.com, Vrbo) and connected email inboxes as accounts. Keep the website booking form, walk-ins, and calendar sync as operational features, not account connection choices. Derive email status from stored mailbox accounts rather than a manual toggle.

## 2. Mail intelligence

Sync messages from each mailbox into a private, account-scoped index with stable message and thread IDs. Store sender, subject, received time, sanitized text, and sync cursor. Run classification on new or changed threads in a Supabase Edge Function and save actionable highlights. Deduplicate repeated notices and preserve a link to the source email. A booking inquiry is never called a confirmed reservation unless a booking record confirms it.

Implemented locally: triage jobs are associated with a mailbox and page; keyword + AI flags for booking/inquiry/cancellation/urgent; saved highlights appear on Email and Dashboard; Email auto-flags the visible page on load (no manual Analyze button). Staff see subject and sender only; bodies stay server-side. AI drafts replies that staff must approve before SMTP send (`POST /api/email/reply`). A durable background mailbox index and notifications independent of visits still remain.

## 3. Site-wide assistant

Add a persistent assistant panel to the operations shell. Its server-side retrieval layer searches the mail index and reads relevant InnSync records (bookings, messages, room inventory, payments, sync health). Send only the selected evidence to the AI model. Return concise answers with source links and timestamps, and say when the evidence is insufficient.

Implemented locally: read-only assistant panel on every operations page; sends a bounded snapshot of currently loaded records and saved email highlights to an async Edge Function. Email reply is a separate staff-approved SMTP workflow, not auto-send. The full retrieval layer and long-running conversation memory remain future work.

## 4. Proactive briefing

Show the highest priority saved highlights on the dashboard and in the assistant panel. Let a user dismiss or resolve each item without deleting its source. Run periodic ingestion and analysis independently of page visits so Vercel request duration does not govern mailbox processing.

Implemented locally: dashboard Email alerts card with booking/inquiry counts and Refresh alerts; deep-links highlight the inbox row without opening message bodies.

## Delivery checks

- Verify each account and message is scoped to the correct workspace before indexing or retrieval.
- Add user authentication and workspace authorization before exposing saved email content or a site-wide assistant in production. Current email API routes have no user identity check.
- Staff sign-in and server route checks are prepared locally. Production requires a Supabase Auth user for the first administrator, staff membership, and `SUPABASE_SERVICE_ROLE_KEY` set server-side before revoking anonymous mailbox-table access.

## Release order

1. Set `SUPABASE_SERVICE_ROLE_KEY` on the frontend server locally and in Vercel. Never prefix it with `NEXT_PUBLIC_`.
2. Create the first administrator through Supabase Authentication, then add their user ID to `staff_users`.
3. Apply `20261129000012_private_mail_tables.sql` to remove anonymous mailbox-table access.
4. Deploy the frontend. Check staff sign-in, mailbox listing, saved briefing, source links, and assistant jobs.

The briefing currently reviews the newest 10 messages per connected inbox when Email or Dashboard is opened. A scheduled mailbox index that works without an open page is a separate next phase; the current implementation must not be presented as continuous background monitoring.
- Keep mailbox credentials and AI keys server-side; do not send entire inboxes to the browser or model.
- Check email source links, duplicate handling, empty states, and factual distinctions between inquiry and confirmed booking.
