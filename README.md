# InnSync by Dirt Trails

**Every Booking. One Dashboard.** A hotel operations dashboard that brings bookings from Booking.com, Expedia, Rasaven and Trip.com, your own website and the front desk into one screen, keeps every channel's room availability in step, and prevents double bookings.

This package has the full front end, the Supabase back end (database, triggers and Edge Functions), documentation and test tools.

## What is in the box
```
frontend/            the Next.js app (App Router, one route per section)
  app/               routes: /, /bookings, /messages, /rooms, /calendar, /guests,
                     /cash, /chat, /integrations, /reports, /webhooks, /settings, /book
  features/          page UI for each route
  lib/domain/        inventory rules, seed data, and the hotel engine
  public/booking-widget.js
  legacy/            the previous single-page prototype
backend/supabase/
  migrations/        4 migrations, run in order (tables, triggers, inventory engine)
  seed.sql           sample data: 22 bookings per booking platform, website and walk-in bookings, messages, payments, chat
  functions/
    inbound-webhook/      signed events in from PMS, booking engines, channel managers
    availability/ book/   public functions used by the website widget
    channel-sync-worker/  pushes availability to each booking platform (connectors to complete)
    dispatch-outbox/      delivers webhooks to other systems, with retries
docs/                integration-guide.md, inventory-and-channels.md
tools/               make-seed.js, smoke-test.py, live-mock-test.py
```

## 1. Try it now (demo mode, no setup)
```
cd frontend
npm install
npm run dev
```
Open http://localhost:3000. Each section is its own page (Dashboard, Bookings, Messages, Rooms, and the rest). Sample data is held in the browser and resets on a full refresh. Simulated bookings and messages arrive every few seconds, some of which are rejected because no room is free.

The previous single-page prototype is kept in `frontend/legacy/` (`python -m http.server` from that folder still opens it).

## 2. Connect your Supabase project
1. Create a project at supabase.com.
2. In the SQL editor run, in order: `migrations/20261113000001_schema.sql`, `…000002_integration.sql`, `…000003_finance.sql`, `…000004_inventory.sql`, then `seed.sql`. (With the Supabase CLI: put `backend/supabase` in your project and run `supabase db reset`.)
3. Copy `frontend/.env.example` to `frontend/.env.local` and paste your **Project URL** and **anon public key** as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never use the service_role key there.
4. Host the Next.js app (`npm run build` then `npm start`), or any host that runs Node.

### Functions and secrets
```
supabase functions deploy inbound-webhook --no-verify-jwt
supabase functions deploy availability --no-verify-jwt
supabase functions deploy book --no-verify-jwt
supabase functions deploy dispatch-outbox
supabase functions deploy channel-sync-worker
supabase secrets set INBOUND_SECRET=choose-a-long-random-string
```
Schedule `dispatch-outbox` and `channel-sync-worker` every minute (pg_cron snippet at the end of the integration migration). Details: `docs/inventory-and-channels.md`.

## 3. The tabs
| Tab | What it does |
|---|---|
| Dashboard | Summary cards, platform cards, AI inbox, room availability, today's arrivals, calendar, quick stats |
| Bookings | Filter by status or platform; confirm, check in or out, cancel (frees the room) or reinstate (re-checks availability); "+ Walk-in booking" |
| Messages & Inquiries | Urgent and consultation messages, reply, AI suggestion, assign, resolve |
| Room Availability | Every room with its current guest and channel, a 14-day free-room grid, a walk-in booking form, and a double-booking test |
| Calendar | Arrivals, departures and stays per day |
| Guests | Searchable guest list |
| Cash Flow | Manager and Finance: cash received, refunds, expected payments, charts, transactions, monthly report |
| Team Chat | Manager ↔ Finance and Daily operations channels |
| Accounts & Integrations | Channel cards, inventory sync log, reconciliation with one-click resync, website booking engines, live activity |
| Reports | Reservations by source, booking value kept separate from cash |
| API & Webhooks | Connected systems, delivery log, simulated inbound events (including a Rasaven booking) |
| Settings | Role preview, preferences, light/dark/auto theme |

## How double booking is prevented
One list of rooms; one way to create a booking (`create_booking()`); a database constraint as the last line of defence; and an automatic availability push to every other channel after each change. Walk-ins, OTAs and your website all use the same path. See `docs/inventory-and-channels.md`.

## What is real and what is simulated
- **Real:** the interface, the room inventory and double-booking logic, the database design, triggers, signed webhooks, the website widget and its functions, and reads and writes to Supabase.
- **Needs you:** connectors for Booking.com, Expedia, Trip.com and Rasaven. These platforms require approved API access or a channel manager, and Rasaven's route must be confirmed with Rasaven. Until a connector is configured, sync jobs fail visibly and are never reported as sent.
- **Simulated in demo mode only:** OTA connections, incoming bookings and messages, teammate chat replies, webhook deliveries.

## Before real use
- The included database rules let anyone with the public key read and write. They are prototype-only. Add staff sign-in and per-hotel rules (a `hotel_id` on every table plus a membership table).
- The Manager, Finance and Front Desk roles in the page are a preview and must be enforced in the database.
- Add bot protection and rate limiting in front of the `book` function.
- Cash figures count only payments marked received.

## Tests
```
python3 tools/smoke-test.py $(pwd)/frontend/legacy/index.html
python3 tools/live-mock-test.py $(pwd)/frontend/legacy/index.html
```
Both need `pip install playwright` and `playwright install chromium`. The first clicks through every tab and checks that no room is double-booked. The SQL and the Edge Functions have not been run against a live Supabase project.

`node tools/make-seed.js 2026-11-18` regenerates `seed.sql` relative to the day you give.
