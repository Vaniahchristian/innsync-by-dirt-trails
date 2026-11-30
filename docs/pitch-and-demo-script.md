# InnSync — Pitch & Demo Script

**Product line:** Every booking. One dashboard.  
**Audience:** Hotel owners, GMs, front-desk leads, and ops managers.  
**Goal of this doc:** What to say, what to click, what to avoid, and how to close.

Use this as a live script. Sections marked **Say** are spoken lines. Sections marked **Do** are clicks. Adjust timing to the room; do not invent features that are not in the build.

---

## 1. Positioning (30–60 seconds)

### One-liner

> InnSync is the front-desk operations dashboard that pulls every booking channel into one screen — so your team keeps rooms in sync, stops double bookings, and clears today’s arrivals and messages without hopping between OTAs and inboxes.

### Problem (paint it)

> Right now the desk lives in five tabs: Booking.com, Expedia or Airbnb, the hotel inbox, WhatsApp or OTA messages, and a spreadsheet for who is arriving. When one channel sells a room, the others don’t always know. Guests email for December and nobody flags it until someone opens Gmail. Replies go out inconsistently. By noon the shift is already behind.

### Solution (name the jobs)

> InnSync gives the shift one workspace:
>
> 1. **See the day** — bookings, messages, rooms, cash signals.  
> 2. **Protect inventory** — one room list is the truth; channels get pushed so you don’t oversell.  
> 3. **Clear the inbox** — AI flags booking and inquiry mail, drafts a reply, staff approve before anything sends.  
> 4. **Ask the board** — a read-only assistant answers from what’s loaded in the workspace.

### Who it’s for

Front-desk and daytime ops staff first. Managers use reports, cash, and integrations. Not a guest marketing site — it’s the staff tool for the shift.

### Brand tone while presenting

Clear, steady, operational. Prefer tables and status over buzzwords. Do not sell “AI magic”; sell **faster desk work with a human in the loop**.

---

## 2. Discovery questions (before the screen)

Ask 3–5 of these. Use answers to pick which demo beats to emphasize.

1. How many OTAs / booking sites do you sell on today?  
2. Who owns the reservations inbox — Gmail, Microsoft 365, IONOS, something else?  
3. Have you ever double-booked a room across two channels? What happened?  
4. How does the morning shift decide what to open first?  
5. Do guest emails about new bookings get answered from a shared inbox or personal accounts?  
6. Who is allowed to send guest email — anyone on desk, or a supervisor?

**Map answers → demo emphasis**

| They care about… | Lean on… |
|---|---|
| Overselling / sync | Rooms double-booking test + Integrations Resync |
| Email chaos | Email connect → flags → Generate draft → Approve & send |
| Morning scramble | Dashboard metrics + Email alerts + bell |
| “Will AI send without us?” | Approve & send gate + assistant read-only |
| Channels / Airbnb / Booking.com | Integrations Repull cards |

---

## 3. Pre-demo checklist (do this the day before)

### Environment

- [ ] Demo URL ready (Vercel or local). Prefer production-like data for credibility.  
- [ ] Staff sign-in works (production). On **localhost + development**, auth middleware is bypassed — say so if asked.  
- [ ] At least one **test mailbox** connected (Google or IMAP). Prefer a non-guest address.  
- [ ] A few emails that look like bookings/inquiries in that inbox (or use real flagged ones).  
- [ ] `GEMINI_API_KEY` set (frontend + Supabase Edge secrets) so triage, draft, summarise, and assistant work.  
- [ ] `MAILBOX_SECRET` set so mailbox credentials save.  
- [ ] Optional: `GOOGLE_CLIENT_*` for “Connect with Google”; otherwise demo IMAP.  
- [ ] Optional: `REPULL_API_KEY` for live Airbnb / Booking.com / Vrbo connect; otherwise show seeded bookings + inventory story without claiming live OTA OAuth.

### Browser

- [ ] Signed in as **Manager** (or default role that can open Cash if you show it).  
- [ ] Wide desktop window; sidebar visible.  
- [ ] Close unrelated tabs; silence notifications.  
- [ ] Optional: run **Take a tour** once yourself so you know the 10 steps.

### Safety

- [ ] **Never Approve & send to a real guest** in a sales demo. Use a test recipient thread or stop after Generate draft.  
- [ ] Messages → **Send** on OTA threads is **not** a live OTA send — say that if you show it.  
- [ ] Clear the Rooms **double-booking test** holds after the drill.

---

## 4. Full demo script (15–20 minutes)

Recommended order matches how a shift actually works.

| # | Beat | Time | Route |
|---|---|---|---|
| A | Open + promise | 1 min | `/` |
| B | Dashboard & email alerts | 2–3 min | `/` |
| C | Reservations | 2 min | `/bookings` |
| D | Rooms & oversell proof | 3–4 min | `/rooms` |
| E | Email AI (hero) | 4–5 min | `/email` |
| F | Alert bell | 1 min | header |
| G | Integrations & sync | 2–3 min | `/integrations` |
| H | Ask InnSync | 2 min | assistant |
| I | Close | 1–2 min | — |

Optional add-ons if time: Calendar, public `/book`, Reports, Cash.

---

### A. Open (1 min)

**Do:** Land on Dashboard. Sidebar visible. Do not open five apps “to compare” — the point is one screen.

**Say:**

> This is InnSync — the board your front desk would open at the start of a shift. Left side is the whole hotel: overview, daily operations, and platform setup. Top right: product tour, email alert bell, and Ask InnSync. Everything else is the work of the day.

If they ask for a guided pass: click **Take a tour** and narrate lightly, or skip and stay in control of pacing.

---

### B. Dashboard & email alerts (2–3 min)

**Do:**

1. Point at metrics: bookings today, open messages, rooms occupied, 7-day booking value.  
2. Optionally change **View platform** to show channel focus.  
3. Scroll to **Email alerts**.  
4. Click a filter (Booking / Inquiry / High priority) if alerts exist.  
5. Optionally **Summarise with AI** (wait; narrate).  
6. Click one alert → deep-links into Email.

**Say:**

> First question every morning: what needs attention? These cards answer without opening each OTA. Below that, email that looks like a booking or inquiry is already flagged. You can filter, refresh after new mail, or ask AI for a short summary — then jump straight into the message. This is not a separate Gmail tab; it’s on the same board as rooms and arrivals.

**If alerts are empty:**

> No flags yet usually means no inbox connected or no booking-like mail on the first page. We’ll connect an inbox next — the empty state is honest.

---

### C. Reservations (2 min)

**Do:** Open **Bookings**. Filter by status or platform. Select a reservation. Change status (e.g. Confirm → Checked In) if safe on demo data. Point at **Walk-in booking**.

**Say:**

> Every channel’s stay lands in one list. Desk can confirm, check in, check out, or cancel. Cancel frees the room so inventory can sell again. Walk-in jumps to rooms so a guest who walks up still hits the same availability rules as Booking.com.

---

### D. Rooms & oversell proof (3–4 min) — core credibility

**Do:**

1. Open **Room Availability**.  
2. Show room types, free tonight, 14-day grid.  
3. Walk through **walk-in**: pick dates → Check availability → Create booking (demo data OK).  
4. Run **Double-booking test** if present → show a reject when no room is free.  
5. **Clear** the test afterward.

**Say:**

> This is the product promise: one room list is the truth. Website, walk-in, and channel bookings all check the same inventory. If nothing is free, the request is rejected — we would rather show a clean “no” than invent a room. After a booking, InnSync’s job is to push availability out so other channels don’t keep selling what you just filled.

**Bridge:**

> Channels and resync live under Accounts & Integrations — we’ll open that after email, because email is where a lot of independent hotels still take bookings.

---

### E. Email inbox & AI replies (4–5 min) — hero beat

**Do:**

1. Open **Email**.  
2. If needed: **Connect email** → **Connect with Google** *or* IMAP form → Add IMAP inbox.  
3. Select the account; wait for inbox + flagging (“Flagging…”).  
4. Open a flagged or normal message (full body sheet).  
5. In **Flagged messages & draft replies**: **Generate draft** → edit one sentence aloud → stop before send **or** Approve & send only to a test address.  
6. Point at **Discard**.

**Say:**

> Hotels still get “can we book December?” by email. InnSync connects Gmail with Sign in with Google, or any normal IMAP host — IONOS, cPanel, Microsoft 365. On each page of the inbox it flags bookings, inquiries, cancellations, and urgent mail. Staff open the full message here — subject and sender aren’t enough.

> For a flag, press Generate draft. The AI writes a reply from the thread. You edit it. Approve & send is the only path that hits SMTP. Nothing auto-sends to a guest. That human gate is intentional.

**Honest limits (say if asked):**

> Triage runs when you open Email or refresh alerts — it is not a 24/7 background watcher of every mailbox yet. It looks at the current page of messages, typically ten at a time.

---

### F. Alert bell (1 min)

**Do:** Click the header **bell**. Show the glimpse list. Note the badge clears after open. Click through to an alert or **Open inbox**.

**Say:**

> When the desk is on another page, the bell still shows what’s flagged. Opening it clears the unread count so the team knows what’s already been glanced at. Same alerts as the dashboard card — different entry point.

---

### G. Accounts & inventory sync (2–3 min)

**Do:** Open **Accounts & Integrations**.

1. Channel cards (Airbnb / Booking.com / Vrbo via Repull) — Connect if key works, else narrate.  
2. **Connected inboxes** + Email activity.  
3. **Inventory sync** — drift table if any; **Resync** / “All matched”.  
4. Optional: website booking engine + link to public `/book`.

**Say:**

> Platforms connect here. Email inboxes show up next to channels because reservation mail is part of distribution for many properties. Inventory sync is the oversell insurance: InnSync compares what channels think is free versus what the room list says. Resync pushes truth back out. The website engine can embed InnSync’s widget or receive webhooks so direct bookings hit the same inventory.

**If Repull isn’t configured:**

> Live OTA OAuth needs the Repull key in this environment. The inventory rules and demo bookings still show the model; connecting your channels is a setup step, not a slide.

---

### H. Ask InnSync (2 min)

**Do:** Open **Ask InnSync**. Try one suggested prompt, e.g. “What needs attention today?” or “Which bookings are arriving today?” Wait for the job (can take several seconds). Show the structured answer.

**Say:**

> This is a read-only ops assistant. It answers from bookings, messages, rooms, payments, sync activity, and email highlights already loaded here. It will not invent a booking, send mail, or change a reservation. Think “brief the manager,” not “run the hotel alone.”

---

### I. Close (1–2 min)

**Say:**

> Recap: one board for the shift, one inventory truth, email that flags and drafts with staff approval, and an assistant that reads but doesn’t act. Next step is usually: connect your real inbox on a staging property, connect one channel, and run a morning shift with the desk lead watching.

**Ask:**

> Which of those four jobs hurts most this week — oversell risk, inbox lag, morning visibility, or channel setup? We’ll start there.

---

## 5. Short versions

### 5-minute executive walkthrough

1. Dashboard metrics + Email alerts (1.5 min)  
2. Rooms free tonight + double-booking reject (1.5 min)  
3. Email: open flag → Generate draft → show Approve & send gate (1.5 min)  
4. Close with inventory + human-in-the-loop (0.5 min)

### 10-minute ops walkthrough

Full script beats A → B → D → E → G → I (skip C/F/H or compress).

### Investor / partner pitch (talk track, light UI)

> InnSync sits where hotel software usually splits: channel inventory vs front-desk inbox. We unify both for independent and small-group properties that still live in OTAs plus email. The wedge is operational honesty — reject when full, never silent-send AI mail — and a UI staff can run on a bright daytime shift without training theatre.

---

## 6. Objection handling

| Objection | Response |
|---|---|
| “We already have a PMS / channel manager.” | InnSync is the **ops board** for the desk: day view, email triage with approve-to-send, and inventory truth. It can sit beside a PMS; inbound webhooks and engines are how other systems feed it. |
| “Will AI email my guests?” | No. Draft only. **Approve & send** is explicit. Discard drops the draft. |
| “Does it watch email all day?” | Not continuous background monitoring yet. Flags refresh when staff open Email or hit Refresh alerts. Roadmap can add deeper monitoring; don’t promise it live. |
| “We’re on Gmail / IONOS / Microsoft.” | Google OAuth for Gmail Workspace; IMAP for the rest. Same Email page. |
| “What about Airbnb / Booking.com?” | Repull-backed connect on Integrations when the API key is set. Inventory still applies to all bookings in the room list. |
| “Front desk isn’t technical.” | Tour + dense but familiar tables. Primary actions are labeled (Connect email, Generate draft, Approve & send, Resync). |
| “Is this demo data?” | Be honest: browser demo mode resets on refresh; Supabase-backed deploys hold live accounts and mail. Show Settings data-source line if useful. |
| “Security of mailbox passwords?” | Credentials encrypted with `MAILBOX_SECRET`; Google path stores a refresh token, not the user’s password in the clear. Staff session required for mailbox APIs in production. |

---

## 7. Words to use / avoid

**Use:** front desk, shift, inventory truth, oversell, flag, draft, approve, channel, walk-in, arrivals.  
**Avoid:** autonomous agent, fully automated guest messaging, “AI runs your hotel,” continuous 24/7 inbox AI (unless/until built), fake “synced to Booking.com” if the connector job failed.

---

## 8. Demo data & feature map (quick reference)

| Area | What to show | Do not claim |
|---|---|---|
| Dashboard | Metrics, platform filter, Email alerts, arrivals | That alerts exist without a connected mailbox |
| Bookings | Filters, status changes, walk-in link | |
| Messages | OTA-style threads, suggest reply | That Send posts to the OTA |
| Email | Google/IMAP, flags, full message, draft, approve | Continuous monitoring; auto-send |
| Rooms | Occupancy, walk-in, double-booking test | |
| Calendar | Month grid, day detail | |
| Integrations | Channels, inboxes, Resync, website engine | Live OTA push if worker/connectors aren’t configured |
| Assistant | Read-only Q&A from loaded context | Actions, sending mail, inventing records |
| Cash / Reports | Manager metrics | Front Desk can edit finance (UI may lock) |
| Public `/book` | Guest booking against same inventory | |

---

## 9. Suggested leave-behind (one paragraph)

> InnSync is a hotel operations dashboard for front-desk teams: one place for reservations across channels, room inventory that refuses oversells, and email that flags booking inquiries and drafts replies for staff approval before send. Ask InnSync answers questions from the live board without changing data. Start with your reservations inbox and one booking channel; expand from the morning shift.

---

## 10. After the meeting

1. Send this leave-behind + staging URL.  
2. Schedule a **desk-lead dry run** (30 min) with their test inbox connected.  
3. Checklist for pilot: staff users, `MAILBOX_SECRET`, Gemini secrets, one Repull channel or webhook engine, success = morning shift run without leaving InnSync for Gmail/OTA tabs.  
4. Capture which beat landed (oversell vs email vs dashboard) for the next pitch.

---

## Related docs

- `PRODUCT.md` — audience and purpose  
- `docs/inventory-and-channels.md` — inventory rules and channel sync  
- `docs/email-ai-setup.md` — Gemini + mailbox secrets  
- `docs/integration-guide.md` — webhooks and engines  
- In-app **Take a tour** — 10-step front-desk path aligned with this script  
