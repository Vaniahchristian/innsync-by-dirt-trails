# InnSync integration guide

InnSync talks to other systems in both directions. Anything that can receive an HTTPS POST can be told when something changes, and anything that can send a signed POST can change InnSync.

```
Your systems (PMS, accounting, housekeeping, website, bots)
   ▲ signed webhooks (outbox, retries)          │ signed events (idempotent)
   │                                            ▼
InnSync ── Supabase (bookings, messages, room_types, activity)
   ▲                                            │
   └── connectors (one per OTA / channel manager) ── OTA APIs (approved access required)
```

## 1. Outbound: InnSync changes → your systems
Every change writes a row to `outbox` through a database trigger, so it fires whether the change came from the dashboard or from any other writer. The `dispatch-outbox` Edge Function delivers each row with retries (30 s, 60 s, 2 min… up to 6 attempts).

| Event | Sent when |
|---|---|
| `booking.created` | a booking is inserted |
| `booking.status_changed` | status changes (`from`, `to`) |
| `availability.changed` | a booking is created, changed or cancelled (room type and dates affected) |
| `message.received` | a guest message arrives |
| `message.replied` | staff reply is added |
| `payment.received` | a payment is marked received (needs `finance.sql`) |

Envelope: `{ "id":"evt_…", "type":"booking.status_changed", "created":"…", "source":"innsync", "data":{…} }`

Headers: `X-InnSync-Event`, `Idempotency-Key`, `X-InnSync-Signature: t=<unix>,v1=<hmac>`

Verify (Node):
```js
const crypto = require("crypto");
function verify(rawBody, header, secret) {
  const [t, v1] = header.match(/t=(\d+),v1=([0-9a-f]+)/).slice(1);
  if (Math.abs(Date.now() / 1000 - +t) > 300) return false;           // replay window
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
```
Respond with any 2xx to acknowledge. De-duplicate on `Idempotency-Key`: retries can deliver the same event twice.

## 2. Inbound: your systems → InnSync
`POST https://YOUR-PROJECT.supabase.co/functions/v1/inbound-webhook` with the same signature scheme, using the `INBOUND_SECRET` function secret.

| Type | `data` |
|---|---|
| `booking.upsert` | a new booking (`platform, guest, room, check_in, check_out`, assigned a free room or rejected with 409) or an update to an existing `id`, e.g. `{"id":"BDC-2001","status":"Cancelled"}` frees the room |
| `message.received` | a `messages` row |

Event `id`s are stored in `inbound_events`, so a repeated id returns `{"status":"duplicate"}` and changes nothing.

## 3. Reading data
Supabase exposes `bookings`, `messages`, `activity` and `room_types` as a REST API (PostgREST), for example `GET /rest/v1/bookings?status=eq.Confirmed`. Use a signed-in user's token, not the anon key, once per-hotel policies exist.

## 4. Adding an OTA or channel manager
Write one connector with `pull(since)`, `push(change)` and `verify()`. `pull` turns the platform's data into the inbound events above. `push` sends availability, rates and booking changes out. Real connectors need each OTA's approved API access or a certified channel-manager partner; InnSync never stores OTA passwords.

## 5. Before production
- Replace the prototype `anon` policies with per-hotel policies (add `hotel_id` to every table plus a membership table).
- Keep signing secrets server-side only (the browser never reads `endpoints.secret`).
- Schedule `dispatch-outbox` with pg_cron or a database webhook.
- Add a dead-letter alert for outbox rows that reach `failed`.


See `inventory-and-channels.md` for rooms, double-booking prevention, channel sync and website booking engines.
