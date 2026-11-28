# InnSync by Dirt Trails

**Every Booking. One Dashboard.** A hotel operations dashboard that brings bookings from Booking.com, Expedia, Rasaven and Trip.com, your own website and the front desk into one screen, keeps every channel's room availability in step, and prevents double bookings.

This package has the full front end, the Supabase back end (database, triggers and Edge Functions), documentation and test tools.

## What is in the box
```
frontend/            the dashboard (plain HTML, CSS, JavaScript, no build step)
  index.html styles.css app.js inventory.js gen.js config.js
  booking-widget.js  widget-demo.html     booking form you embed on your hotel website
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
Open `frontend/index.html`, or: `cd frontend && python3 -m http.server 8080` and visit http://localhost:8080.
Sample data is held in the page and resets on refresh. Simulated bookings and messages arrive every few seconds, some of which are rejected because no room is free.

## 2. Connect your Supabase project
1. Create a project at supabase.com.
2. In the SQL editor run, in order: `migrations/20261113000001_schema.sql`, `…000002_integration.sql`, `…000003_finance.sql`, `…000004_inventory.sql`, then `seed.sql`. (With the Supabase CLI: put `backend/supabase` in your project and run `supabase db reset`.)
3. In `frontend/config.js` paste your **Project URL** and **anon public key**. Never use the service_role key there.
4. Host the `frontend` folder on any static host.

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
python3 tools/smoke-test.py $(pwd)/frontend/index.html
python3 tools/live-mock-test.py $(pwd)/frontend/index.html
```
Both need `pip install playwright` and `playwright install chromium`. The first clicks through every tab and checks that no room is double-booked. The SQL and the Edge Functions have not been run against a live Supabase project.

`node tools/make-seed.js 2026-11-18` regenerates `seed.sql` relative to the day you give.
