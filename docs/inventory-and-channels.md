# Rooms, channels and double-booking prevention

## The rule
InnSync keeps **one list of rooms** (`room_units`, for example CR-101, CS-201) and every booking is assigned a specific room. A booking can only be created through one path, `create_booking()`, whether it comes from Booking.com, Expedia, Rasaven, Trip.com, your website or the front desk. If no room of the requested type is free for every night, the request is rejected (HTTP 409 `no_availability`). Nothing is oversold.

Three layers enforce this:
1. **`create_booking()`** locks the room type, picks a free room and inserts the booking in one step.
2. **`no_double_booking` constraint** (Postgres exclusion constraint) makes it impossible for two non-cancelled bookings to hold the same room on overlapping nights, even if something bypasses the function.
3. **The dashboard** runs the same check before showing a result, so staff see a rejection immediately.

Cancelling a booking frees its room automatically. Reinstating one re-checks availability first.

## What happens after a booking (the automation)
```
booking arrives (OTA / website / walk-in)
   → create_booking() assigns a room or rejects
   → trigger queues an availability push for every OTHER connected channel (sync_jobs)
   → webhook subscribers get booking.created and availability.changed (outbox)
   → channel-sync-worker sends the true availability to each channel and records it (channel_inventory)
   → reconciliation_drift shows any channel whose numbers differ from InnSync's
```
The channel the booking came from is not pushed to, because it already knows. The Website channel needs no push: the widget reads live availability.

## Reconciliation
`channel_inventory` holds what each channel last confirmed. `reconciliation_drift` compares it with InnSync's availability and labels each difference as **overbooking risk** (channel shows more rooms than InnSync) or **lost sales** (fewer). The Accounts & Integrations screen lists the differences and "Resync" queues corrections. Run the worker on a schedule so differences are found and fixed without anyone clicking.

## Walk-ins
The Rooms & availability screen has a walk-in form. It calls the same `create_booking()` (platform `Walk-in`), records a cash, mobile money or card payment if the guest pays now, and triggers the same channel updates.

## Connecting website booking engines
Three methods, all feeding the same check:
| Method | How | Status |
|---|---|---|
| **InnSync widget** | Paste the snippet from Accounts & Integrations into your site. The widget calls the `availability` and `book` functions. | Ready |
| **Existing engine sends webhooks** | The engine POSTs new, changed and cancelled bookings to `inbound-webhook`, signed with its own secret (`X-InnSync-Engine` header). | Ready. The engine must be able to send webhooks |
| **Existing engine API (polling)** | A connector polls the engine and turns bookings into `booking.upsert` events. | Needs a connector written per engine |

Once an engine is registered, its bookings are checked, assigned a room and pushed to the other channels with no further steps. Before production, add bot protection and rate limiting in front of the `book` function.

## Booking platforms: what is and is not included
- **Booking.com, Expedia, Trip.com:** these platforms only allow connections through their approved connectivity programmes or certified channel managers. The channel-sync-worker has a connector slot for each, but you must obtain access and complete the adapter. Until configured, jobs fail with a clear message; they are never shown as sent.
- **Rasaven:** its integration route (API, channel manager or webhook) has to be confirmed with Rasaven. The `RASAVEN_API_URL` / `RASAVEN_API_TOKEN` slot accepts InnSync's generic JSON push so a Rasaven-provided endpoint can be wired in, and its bookings can arrive through `inbound-webhook` if Rasaven can send them.
- Incoming bookings from any of them use `booking.upsert` on `inbound-webhook`, which calls `create_booking()`.

## Setup order
1. Run the four migrations, then `seed.sql`.
2. Deploy functions: `inbound-webhook` (with `--no-verify-jwt`), `availability` and `book` (with `--no-verify-jwt` so websites can call them), `dispatch-outbox`, `channel-sync-worker`.
3. Set secrets: `INBOUND_SECRET`, and per channel `BOOKINGCOM_API_URL/TOKEN`, `EXPEDIA_…`, `RASAVEN_…`, `TRIPCOM_…` when you have access.
4. Schedule `dispatch-outbox` and `channel-sync-worker` every minute (pg_cron snippet at the end of the integration migration).
