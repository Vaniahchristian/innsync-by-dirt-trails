import { supabaseConfig } from "@/lib/config";
import { CHANNELS, STAFF } from "./constants";
import { money, nightsBetween, rid, secret } from "./format";
import { availableOn, freeUnit, inventoryDrift, minAvailable, scarcest } from "./inventory";
import { dadd, dstr, genSeed, OTAS, PFX, ROOMS, UNITS } from "./seed";
import { defaultIntegrationState, INTEGRATIONS, type IntegrationStatus } from "@/lib/integrations/catalog";
import { emailIngestionService, imapSyncService, repullService, type PipelineResult } from "@/lib/integrations/gateway";
import { OUTBOUND_EVENTS, PLATFORMS, type Booking, type Endpoint, type HotelSnapshot, type IntegrationEventRecord, type NewBooking, type OutboxItem, type Role, type SyncJob, type ThemeMode } from "./types";

const ROOM_NAMES = ROOMS.map((room) => room[0]);

const DEMO_ENDPOINTS: Endpoint[] = [
  { id: "ep1", key: "pms", name: "Hotel PMS (demo)", url: "https://pms.example.com/hooks/innsync", events: [...OUTBOUND_EVENTS], active: true },
  { id: "ep2", key: "accounts", name: "Accounting (demo)", url: "https://accounts.example.com/webhooks/bookings", events: ["booking.created", "booking.status_changed", "payment.received"], active: true, flaky: true },
  { id: "ep3", key: "housekeeping", name: "Housekeeping app (demo)", url: "https://hk.example.com/innsync", events: ["booking.status_changed", "availability.changed"], active: true },
];

function emptySnapshot(): HotelSnapshot {
  return {
    ready: false,
    live: false,
    bookings: [],
    messages: [],
    activity: [],
    payments: [],
    chat: [],
    syncs: [],
    channelInventory: [],
    engines: [],
    endpoints: [],
    outbox: [],
    units: [],
    connected: Object.fromEntries(PLATFORMS.map((platform) => [platform, platform === "Website" || platform === "Walk-in"])),
    integrations: defaultIntegrationState(),
    mailbox: null,
    integrationEvents: [],
    role: "Manager",
    theme: "auto",
    prefs: { auto: false, mfa: false, alerts: false },
    toast: null,
    endpointSecret: null,
    engineNotice: null,
    drill: null,
    lastRead: {},
  };
}

export const SERVER_SNAPSHOT: HotelSnapshot = emptySnapshot();

export class HotelEngine {
  private snapshot: HotelSnapshot = emptySnapshot();
  private seenEvents = new Set<string>();
  private listeners = new Set<() => void>();
  private started = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private calendarTimer: ReturnType<typeof setTimeout> | null = null;
  private pulling = false;
  private seen = new Set<string>();
  private outboxSeq = 0;
  private bookingSeq = 0;
  private messageSeq = 0;

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return this.snapshot;
  }

  start() {
    if (this.started) return;
    this.started = true;
    void this.boot();
  }

  private async boot() {
    const theme = readTheme();
    this.snapshot.theme = theme;
    applyTheme(theme);
    if (supabaseConfig.url && supabaseConfig.key) {
      try {
        await this.loadRemote();
        this.snapshot.live = true;
        await this.refreshIntegrations();
      } catch (error) {
        this.loadDemo();
        this.snapshot.live = false;
        this.snapshot.toast = "Supabase unavailable (" + (error instanceof Error ? error.message : "error") + ") – showing demo data";
      }
    } else {
      this.loadDemo();
    }
    this.snapshot.ready = true;
    this.publish();
    this.armTick();
    void this.pullInbound();
    this.scheduleCalendarSync();
  }

  private loadDemo() {
    const seed = genSeed(new Date());
    this.snapshot.bookings = seed.bookings;
    this.snapshot.messages = seed.messages;
    this.snapshot.activity = seed.activity;
    this.snapshot.payments = seed.payments;
    this.snapshot.chat = seed.chat;
    this.snapshot.syncs = seed.syncs;
    this.snapshot.channelInventory = seed.chinv;
    this.snapshot.engines = seed.engines;
    this.snapshot.endpoints = DEMO_ENDPOINTS.map((endpoint) => ({ ...endpoint, events: [...endpoint.events] }));
    this.snapshot.outbox = [];
    this.snapshot.units = UNITS.map((unit) => ({ ...unit }));
    this.snapshot.connected = Object.fromEntries(PLATFORMS.map((platform) => [platform, true]));
    this.snapshot.integrations = defaultIntegrationState();
    this.seenEvents = new Set();
    this.snapshot.integrationEvents = [];
    this.note(repullService(this.seenEvents, { platform: "Booking.com", externalRef: "BDC-4410", eventId: "repull-bdc-4410", kind: "reservation" }));
    this.note(emailIngestionService(this.seenEvents, { platform: "Booking.com", externalRef: "BDC-4410", eventId: "mail-bdc-4410", kind: "reservation" }));
    this.note(imapSyncService(this.seenEvents, { platform: "Expedia", externalRef: "EXP-7781", eventId: "mail-exp-7781", kind: "reservation" }));
  }

  private async loadRemote() {
    const get = async (path: string) => {
      const response = await fetch(`${supabaseConfig.url}/rest/v1/${path}`, { headers: this.headers() });
      if (!response.ok) throw new Error(path.split("?")[0] + " " + response.status);
      return response.json();
    };
    const optional = (path: string) => get(path).catch(() => []);
    const [bookings, messages, activity, endpoints, outbox, units, payments, chat, syncs, channelInventory, engines] = await Promise.all([
      get("bookings?select=*&order=created_at.desc"),
      get("messages?select=*&order=received_at.desc"),
      get("activity?select=*&order=created_at.desc&limit=200"),
      optional("endpoints?select=id,key,name,url,events,active"),
      optional("outbox?select=*&order=created_at.desc&limit=100"),
      optional("room_units?select=*"),
      optional("payments?select=*"),
      optional("team_messages?select=*&order=created_at.asc"),
      optional("sync_jobs?select=*&order=created_at.desc&limit=60"),
      optional("channel_inventory?select=*"),
      optional("booking_engines?select=id,name,url,method,created_at"),
    ]);
    this.snapshot.bookings = bookings;
    this.snapshot.messages = messages;
    this.snapshot.activity = activity;
    this.snapshot.endpoints = endpoints;
    this.snapshot.outbox = outbox;
    this.snapshot.payments = payments;
    this.snapshot.chat = chat;
    this.snapshot.syncs = syncs;
    this.snapshot.channelInventory = channelInventory;
    this.snapshot.engines = engines;
    if (units.length) this.snapshot.units = units.map((unit: { id: string; room_type: string }) => ({ id: unit.id, type: unit.room_type }));
    else if (!this.snapshot.units.length) this.snapshot.units = UNITS.map((unit) => ({ ...unit }));
  }

  private headers() {
    return {
      apikey: supabaseConfig.key,
      Authorization: "Bearer " + supabaseConfig.key,
      "Content-Type": "application/json",
    };
  }

  private post(table: string, row: unknown) {
    if (!this.snapshot.live) return;
    void fetch(`${supabaseConfig.url}/rest/v1/${table}`, { method: "POST", headers: this.headers(), body: JSON.stringify(row) }).catch(() => undefined);
  }

  private patch(table: string, id: string, row: unknown) {
    if (!this.snapshot.live) return;
    void fetch(`${supabaseConfig.url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: this.headers(), body: JSON.stringify(row) }).catch(() => undefined);
  }

  private del(table: string, id: string) {
    if (!this.snapshot.live) return;
    void fetch(`${supabaseConfig.url}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: this.headers() }).catch(() => undefined);
  }

  private publish() {
    this.snapshot = { ...this.snapshot };
    this.listeners.forEach((listener) => listener());
  }

  private toast(message: string) {
    this.snapshot.toast = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.snapshot.toast = null;
      this.publish();
    }, 3000);
  }

  private log(platform: string, type: string, text: string) {
    const row = { platform, type, text, created_at: new Date().toISOString() };
    this.snapshot.activity = [{ id: Date.now(), ...row }, ...this.snapshot.activity];
    if (this.snapshot.live) {
      void fetch(`${supabaseConfig.url}/rest/v1/activity`, { method: "POST", headers: this.headers(), body: JSON.stringify(row) }).catch(() => undefined);
    }
  }

  private postChat(channel: string, sender: string, role: string, text: string) {
    const message = { id: "CM-" + rid(), channel, sender, role, text, created_at: new Date().toISOString() };
    this.snapshot.chat = [...this.snapshot.chat, message];
    this.post("team_messages", message);
    return message;
  }

  setRole(role: Role) {
    this.snapshot.role = role;
    this.publish();
  }

  setTheme(theme: ThemeMode) {
    this.snapshot.theme = theme;
    try {
      localStorage.setItem("innsync-theme", theme);
    } catch {
      /* private mode */
    }
    applyTheme(theme);
    this.publish();
  }

  toggleTheme() {
    const dark = document.documentElement.dataset.theme === "dark";
    this.setTheme(dark ? "light" : "dark");
  }

  setPref(key: keyof HotelSnapshot["prefs"], value: boolean) {
    this.snapshot.prefs = { ...this.snapshot.prefs, [key]: value };
    this.toast("Saved");
    this.publish();
  }

  markChannelRead(channel: string) {
    const stamp = Date.now();
    if ((this.snapshot.lastRead[channel] || 0) >= stamp) return;
    this.snapshot.lastRead = { ...this.snapshot.lastRead, [channel]: stamp };
    this.publish();
  }

  notify(message: string) {
    this.toast(message);
    this.publish();
  }

  async createBooking(input: NewBooking) {
    if (!(input.check_out > input.check_in)) return { ok: false as const, reason: "invalid_dates" };
    if (this.snapshot.live) {
      try {
        const response = await fetch(`${supabaseConfig.url}/rest/v1/rpc/create_booking`, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify({
            p_platform: input.platform,
            p_guest: input.guest,
            p_room: input.room,
            p_check_in: input.check_in,
            p_check_out: input.check_out,
            p_guests: input.guests || 1,
            p_payment: input.payment || "Unpaid",
            p_status: input.status || "Confirmed",
          }),
        });
        if (response.status === 409) {
          this.rejected(input);
          this.publish();
          return { ok: false as const, reason: "no_availability" };
        }
        if (!response.ok) return { ok: false as const, reason: "error " + response.status };
        const booking = (await response.json()) as Booking;
        this.snapshot.bookings = [booking, ...this.snapshot.bookings];
        this.accepted(booking, input);
        this.publish();
        return { ok: true as const, booking };
      } catch (error) {
        return { ok: false as const, reason: String(error) };
      }
    }
    const unit = freeUnit(this.snapshot.bookings, this.snapshot.units, input.room, input.check_in, input.check_out);
    if (!unit) {
      this.rejected(input);
      this.publish();
      return { ok: false as const, reason: "no_availability" };
    }
    const rate = (ROOMS.find((room) => room[0] === input.room) || [0, 0])[1];
    const nights = nightsBetween(input.check_in, input.check_out);
    const booking: Booking = {
      id: input.id || PFX[input.platform] + "-" + (3000 + ++this.bookingSeq),
      platform: input.platform,
      guest: input.guest,
      room: input.room,
      room_unit: unit.id,
      check_in: input.check_in,
      check_out: input.check_out,
      guests: input.guests || 1,
      amount: rate * nights,
      status: input.status || "Confirmed",
      payment: input.payment || "Unpaid",
      eta: input.eta || "15:00",
      created_at: new Date().toISOString(),
    };
    this.snapshot.bookings = [booking, ...this.snapshot.bookings];
    this.accepted(booking, input);
    this.publish();
    return { ok: true as const, booking };
  }

  private accepted(booking: Booking, input: NewBooking) {
    this.emit("booking.created", { booking_id: booking.id, platform: booking.platform, guest: booking.guest, room: booking.room, unit: booking.room_unit });
    this.log(booking.platform, "booking.created", `New booking ${booking.id} from ${booking.guest}: ${booking.room}, unit ${booking.room_unit}, ${booking.check_in}–${booking.check_out}`);
    this.scheduleCalendarSync();
    if (input.payment === "Paid") {
      const payment = {
        id: "PAY-" + rid().toUpperCase(),
        booking_id: booking.id,
        platform: booking.platform,
        amount: booking.amount,
        method: input.method || "Cash",
        status: "received",
        paid_at: new Date().toISOString(),
        due_at: null,
        created_at: new Date().toISOString(),
      };
      this.snapshot.payments = [...this.snapshot.payments, payment];
      this.post("payments", payment);
      this.emit("payment.received", { payment_id: payment.id, booking_id: booking.id, platform: booking.platform, amount: payment.amount, method: payment.method });
    }
    this.afterInventory(booking, "new");
  }

  private rejected(input: NewBooking) {
    const text = `Overbooking prevented: ${input.platform} asked for ${input.room} ${input.check_in}–${input.check_out} but none is free. Request rejected and flagged.`;
    this.log(input.platform, "booking.rejected", text);
    this.postChat("ops", "InnSync", "system", text);
  }

  private afterInventory(booking: Booking, kind: string) {
    this.emit("availability.changed", {
      room_type: booking.room,
      start: booking.check_in,
      end: booking.check_out,
      available: Math.max(0, minAvailable(this.snapshot.bookings, this.snapshot.units, booking.room, booking.check_in, booking.check_out)),
      origin: booking.platform,
    });
    this.queueSync(booking, kind);
  }

  private queueSync(booking: Booking, kind: string) {
    if (this.snapshot.live) return;
    for (const channel of OTAS) {
      if (channel === booking.platform || !this.snapshot.connected[channel]) continue;
      const job: SyncJob = {
        id: "sj_" + rid(),
        channel,
        room_type: booking.room,
        start_date: booking.check_in,
        end_date: booking.check_out,
        reason: kind + " " + booking.id + " (" + booking.platform + ")",
        status: "pending",
        attempts: 0,
        last_error: null,
        created_at: new Date().toISOString(),
        done_at: null,
      };
      this.snapshot.syncs = [job, ...this.snapshot.syncs].slice(0, 60);
      setTimeout(() => this.runJob(job), 700 + Math.random() * 700);
    }
  }

  private runJob(job: SyncJob) {
    job.attempts++;
    if (job.channel === "Trip.com" && job.attempts === 1 && Math.random() < 0.3) {
      job.status = "retrying";
      job.last_error = "Timeout from channel";
      this.publish();
      setTimeout(() => this.runJob(job), 3000);
      return;
    }
    job.status = "done";
    job.last_error = null;
    job.done_at = new Date().toISOString();
    this.snapshot.channelInventory = this.snapshot.channelInventory.map((row) => {
      if (row.channel === job.channel && row.room_type === job.room_type && row.day >= job.start_date && row.day < job.end_date) {
        return { ...row, available: availableOn(this.snapshot.bookings, this.snapshot.units, row.room_type, row.day) };
      }
      return row;
    });
    this.log(job.channel, "sync.success", `Availability for ${job.room_type} ${job.start_date}–${job.end_date} pushed (${job.reason})`);
    this.publish();
  }

  private emit(type: string, data: Record<string, unknown>, only?: string) {
    const envelope = { id: "evt_" + rid(), type, created: new Date().toISOString(), hotel: "demo-hotel", source: (data && (data.origin as string)) || "innsync", data };
    if (this.snapshot.live) return envelope;
    for (const endpoint of this.snapshot.endpoints) {
      const targeted = only ? endpoint.id === only : endpoint.active && endpoint.events.includes(type) && endpoint.key !== data?.origin;
      if (!targeted) continue;
      const item: OutboxItem = {
        id: "ox_" + ++this.outboxSeq,
        endpoint_id: endpoint.id,
        event_type: type,
        payload: envelope,
        status: "pending",
        attempts: 0,
        last_error: null,
        created_at: envelope.created,
      };
      this.snapshot.outbox = [item, ...this.snapshot.outbox].slice(0, 100);
      setTimeout(() => this.attempt(item, endpoint), 900);
    }
    return envelope;
  }

  private attempt(item: OutboxItem, endpoint: Endpoint) {
    item.attempts++;
    if (endpoint.flaky && item.attempts === 1) {
      item.status = "retrying";
      item.last_error = "503 Service Unavailable";
      this.publish();
      setTimeout(() => this.attempt(item, endpoint), 3500);
      return;
    }
    item.status = "delivered";
    item.last_error = null;
    item.delivered_at = new Date().toISOString();
    this.publish();
  }

  changeStatus(id: string, status: string) {
    const booking = this.snapshot.bookings.find((item) => item.id === id);
    if (!booking) return;
    const from = booking.status;
    if (from === "Cancelled" && status !== "Cancelled") {
      const unit = freeUnit(this.snapshot.bookings, this.snapshot.units, booking.room, booking.check_in, booking.check_out, booking.id);
      if (!unit) {
        this.toast("Cannot reinstate: no " + booking.room + " is free for those dates. Double booking prevented.");
        this.publish();
        return;
      }
      booking.room_unit = unit.id;
    }
    booking.status = status;
    if (status === "Cancelled" || from === "Cancelled") this.afterInventory(booking, status === "Cancelled" ? "cancelled" : "reinstated");
    this.emit("booking.status_changed", { booking_id: booking.id, platform: booking.platform, from, to: status });
    this.patch("bookings", booking.id, from === "Cancelled" && status !== "Cancelled" ? { status, room_unit: booking.room_unit } : { status });
    this.log(booking.platform, "booking.updated", `Staff set ${booking.id} to ${status} (recorded here, not sent to ${booking.platform})`);
    this.toast("Saved. Subscribed systems were notified; no OTA is connected, so nothing was sent to it.");
    this.scheduleCalendarSync();
    this.publish();
  }

  async pullInbound() {
    if (this.pulling || typeof window === "undefined") return;
    this.pulling = true;
    try {
      const response = await fetch("/api/integrations/inbound");
      if (!response.ok) return;
      const rows = await response.json() as Array<{ id: string; source: "imap" | "resend"; platform: string; externalRef: string; guest: string; room: string; checkIn: string; checkOut: string; kind: "reservation" | "modification" | "cancellation" }>;
      if (!Array.isArray(rows) || rows.length === 0) return;
      const applied: string[] = [];
      for (const row of rows) {
        const existing = this.snapshot.bookings.find((booking) => booking.id === row.externalRef);
        if (row.kind === "cancellation") {
          if (existing && existing.status !== "Cancelled") this.changeStatus(existing.id, "Cancelled");
        } else if (!existing) {
          await this.createBooking({ id: row.externalRef, platform: row.platform, guest: row.guest, room: row.room, check_in: row.checkIn, check_out: row.checkOut, status: "Confirmed", payment: "Unpaid" });
        }
        const service = row.source === "imap" ? imapSyncService : emailIngestionService;
        this.note(service(this.seenEvents, { platform: row.platform, externalRef: row.externalRef, eventId: row.id, kind: row.kind }));
        applied.push(row.id);
      }
      await fetch("/api/integrations/inbound/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: applied }) });
      this.publish();
    } catch {
      /* mailbox intake is optional while the server starts */
    } finally {
      this.pulling = false;
    }
  }

  private scheduleCalendarSync() {
    if (typeof window === "undefined") return;
    if (this.calendarTimer) clearTimeout(this.calendarTimer);
    this.calendarTimer = setTimeout(() => {
      this.calendarTimer = null;
      const stays = this.snapshot.bookings.map((booking) => ({ id: booking.id, guest: booking.guest, room: booking.room, checkIn: booking.check_in, checkOut: booking.check_out, status: booking.status }));
      void fetch("/api/ical/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stays }) }).catch(() => undefined);
    }, 1000);
  }

  replyToMessage(id: string, text: string) {
    const message = this.snapshot.messages.find((item) => item.id === id);
    const body = text.trim();
    if (!message || !body) return;
    message.thread = [...message.thread, ["h", body]];
    this.emit("message.replied", { message_id: message.id, platform: message.platform, booking_id: message.booking_id, text: body });
    this.patch("messages", message.id, { thread: message.thread });
    this.log(message.platform, "message.reply", "Staff reply saved for “" + message.subject + "” (not sent to the OTA)");
    this.toast("Reply saved – not sent to any OTA.");
    this.publish();
  }

  toggleResolved(id: string) {
    const message = this.snapshot.messages.find((item) => item.id === id);
    if (!message) return;
    message.status = message.status === "resolved" ? "open" : "resolved";
    this.patch("messages", message.id, { status: message.status });
    this.publish();
  }

  assignMessage(id: string, assignee: string) {
    const message = this.snapshot.messages.find((item) => item.id === id);
    if (!message) return;
    message.assignee = assignee;
    this.patch("messages", message.id, { assignee });
    this.publish();
  }

  async refreshIntegrations() {
    if (typeof window === "undefined") return;
    try {
      const response = await fetch("/api/integrations/repull");
      if (!response.ok) return;
      const body = await response.json() as { accounts?: Record<string, string>; mailbox?: { username: string; host: string } | null };
      if (!body.accounts) return;
      this.snapshot.integrations = { ...this.snapshot.integrations, ...body.accounts };
      this.snapshot.mailbox = body.mailbox || null;
      this.snapshot.connected = { ...this.snapshot.connected, "Booking.com": body.accounts.booking === "connected" };
      this.publish();
    } catch {
      /* status stays disconnected until Repull answers */
    }
  }

  async connectRepull(id: string, disconnect: boolean) {
    if (disconnect) {
      const response = await fetch("/api/integrations/repull?provider=" + encodeURIComponent(id), { method: "DELETE" });
      if (!response.ok) {
        this.toast("Repull could not disconnect that channel.");
        this.publish();
        return;
      }
      await this.refreshIntegrations();
      return;
    }
    const response = await fetch("/api/integrations/repull", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: id, redirectUrl: window.location.origin + "/integrations" }),
    });
    const body = await response.json().catch(() => ({}));
    if (typeof body.url === "string") {
      window.location.assign(body.url);
      return;
    }
    this.toast(typeof body.error === "string" ? body.error : "Repull could not start the connection.");
    this.publish();
  }

  setIntegration(id: string, status: IntegrationStatus) {
    const account = INTEGRATIONS.find((item) => item.id === id);
    if (!account || account.builtIn) return;
    this.snapshot.integrations = { ...this.snapshot.integrations, [id]: status };
    const via = account.path === "repull" ? "Repull" : account.path === "email" ? "email" : "its own connection";
    this.log(account.name, status === "disconnected" ? "sync.failed" : "sync.success", status === "disconnected" ? `${account.name} disconnected` : `${account.name} connected through ${via}`);
    this.publish();
  }

  private note(result: PipelineResult) {
    const row: IntegrationEventRecord = {
      id: "ie_" + rid(),
      source: result.source,
      platform: result.platform,
      externalRef: result.externalRef,
      status: result.status,
      received_at: new Date().toISOString(),
    };
    this.snapshot.integrationEvents = [row, ...this.snapshot.integrationEvents].slice(0, 40);
  }

  setConnected(platform: string, connected: boolean) {
    this.snapshot.connected = { ...this.snapshot.connected, [platform]: connected };
    this.log(platform, connected ? "sync.success" : "sync.failed", connected ? "Account connected (simulated)" : "Account disconnected (simulated)");
    this.publish();
  }

  testChannel(platform: string) {
    this.log(platform, "sync.success", "Connection test passed (simulated)");
    this.toast("Simulated test passed for " + platform);
    this.publish();
  }

  resync() {
    const today = dstr(Date.now());
    const drift = inventoryDrift(this.snapshot.channelInventory, this.snapshot.bookings, this.snapshot.units, today);
    if (!drift.length) {
      this.toast("Everything already matches.");
      this.publish();
      return;
    }
    if (this.snapshot.live) {
      drift.forEach((row) => this.post("sync_jobs", { channel: row.channel, room_type: row.room_type, start_date: row.day, end_date: dadd(row.day, 1), reason: "reconciliation", status: "pending" }));
      this.toast(drift.length + " corrections queued for the sync worker.");
      this.publish();
      return;
    }
    drift.forEach((row) => {
      const job: SyncJob = {
        id: "sj_" + rid(),
        channel: row.channel,
        room_type: row.room_type,
        start_date: row.day,
        end_date: dadd(row.day, 1),
        reason: "reconciliation",
        status: "pending",
        attempts: 0,
        last_error: null,
        created_at: new Date().toISOString(),
        done_at: null,
      };
      this.snapshot.syncs = [job, ...this.snapshot.syncs];
      setTimeout(() => this.runJob(job), 600 + Math.random() * 600);
    });
    this.log("All channels", "sync.success", "Reconciliation: " + drift.length + " differences queued for correction");
    this.toast(drift.length + " corrections queued.");
    this.publish();
  }

  addEngine(name: string, url: string, method: string) {
    if (!name || !/^https:\/\//.test(url)) {
      this.toast("Enter a name and the website address (https://…).");
      this.publish();
      return false;
    }
    const signing = method === "webhook" ? secret() : null;
    const engine = { id: this.snapshot.live ? crypto.randomUUID() : "eng_" + rid(), name, url, method, created_at: new Date().toISOString() };
    this.snapshot.engines = [...this.snapshot.engines, engine];
    this.post("booking_engines", { ...engine, secret: signing });
    this.snapshot.engineNotice = { name, method, id: engine.id, secret: signing, endpoint: (this.snapshot.live ? supabaseConfig.url : "https://YOUR-PROJECT.supabase.co") + "/functions/v1" };
    this.log("Website", "sync.success", `Booking engine "${name}" connected (${method}). Its bookings use the same availability check.`);
    this.publish();
    return true;
  }

  removeEngine(id: string) {
    this.snapshot.engines = this.snapshot.engines.filter((engine) => engine.id !== id);
    this.del("booking_engines", id);
    if (this.snapshot.engineNotice?.id === id) this.snapshot.engineNotice = null;
    this.publish();
  }

  async testEngine(id: string) {
    const engine = this.snapshot.engines.find((item) => item.id === id);
    if (!engine) return;
    const today = dstr(Date.now());
    const scarce = scarcest(this.snapshot.bookings, this.snapshot.units, ROOM_NAMES, today, 5, true) || scarcest(this.snapshot.bookings, this.snapshot.units, ROOM_NAMES, today, 5, false);
    if (!scarce) return;
    const result = await this.createBooking({ platform: "Website", guest: "Test from " + engine.name, room: scarce.type, check_in: scarce.day, check_out: dadd(scarce.day, 1), guests: 2, payment: "Unpaid", status: "Pending" });
    this.toast(result.ok ? `Test booking ${result.booking.id} accepted into room ${result.booking.room_unit} from "${engine.name}".` : `Test booking from "${engine.name}" rejected: no room free. Overbooking prevented.`);
    this.publish();
  }

  addEndpoint(name: string, url: string, events: string[]) {
    if (!name || !/^https:\/\//.test(url) || !events.length) {
      this.toast("Enter a name, an https:// URL and at least one event.");
      this.publish();
      return;
    }
    const signing = secret();
    const endpoint: Endpoint = {
      id: this.snapshot.live ? crypto.randomUUID() : "ep_" + rid(),
      key: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name,
      url,
      events,
      active: true,
    };
    this.snapshot.endpoints = [...this.snapshot.endpoints, endpoint];
    this.post("endpoints", { ...endpoint, secret: signing });
    this.snapshot.endpointSecret = signing;
    this.publish();
  }

  toggleEndpoint(id: string) {
    const endpoint = this.snapshot.endpoints.find((item) => item.id === id);
    if (!endpoint) return;
    endpoint.active = !endpoint.active;
    this.patch("endpoints", id, { active: endpoint.active });
    this.publish();
  }

  removeEndpoint(id: string) {
    this.snapshot.endpoints = this.snapshot.endpoints.filter((endpoint) => endpoint.id !== id);
    this.del("endpoints", id);
    this.publish();
  }

  sendTest(id: string) {
    const endpoint = this.snapshot.endpoints.find((item) => item.id === id);
    if (!endpoint) return;
    if (this.snapshot.live) {
      this.post("outbox", { endpoint_id: id, event_type: "test.ping", payload: { id: "evt_" + rid(), type: "test.ping", created: new Date().toISOString(), data: { message: "Hello from InnSync" } }, idempotency_key: "test:" + rid(), status: "pending" });
    } else {
      this.emit("test.ping", { message: "Hello from InnSync" }, id);
    }
    this.toast("Test event queued for " + endpoint.name);
    this.publish();
  }

  simulateCheckIn() {
    if (this.snapshot.live) {
      this.toast("Simulation is demo-only. Send a signed event to inbound-webhook instead.");
      this.publish();
      return;
    }
    const today = dstr(Date.now());
    const booking = this.snapshot.bookings.find((item) => item.status === "Confirmed" && item.check_in === today) || this.snapshot.bookings.find((item) => item.status === "Confirmed");
    if (!booking) return;
    const result = this.inbound({ id: "in_" + rid(), type: "booking.upsert", source: "pms", data: { id: booking.id, platform: booking.platform, status: "Checked In" } });
    this.toast(`PMS event ${result}: ${booking.id} is now Checked In. Other subscribed systems were notified.`);
    this.publish();
  }

  async simulateRasaven() {
    if (this.snapshot.live) {
      this.toast("Simulation is demo-only. Send a signed event to inbound-webhook instead.");
      this.publish();
      return;
    }
    const today = dstr(Date.now());
    const scarce = scarcest(this.snapshot.bookings, this.snapshot.units, ROOM_NAMES, today, 3, false);
    if (!scarce) return;
    const name = ["Aisha", "Peter"][Math.floor(Math.random() * 2)] + " Kato";
    const result = await this.createBooking({ platform: "Rasaven", guest: name, room: scarce.type, check_in: scarce.day, check_out: dadd(scarce.day, 1), guests: 2, payment: "Unpaid", status: "Confirmed" });
    this.toast(result.ok ? `Rasaven booking ${result.booking.id} accepted into room ${result.booking.room_unit}. Other channels are being updated.` : "Rasaven request rejected: no room free. Overbooking prevented.");
    this.publish();
  }

  private inbound(envelope: { id: string; type: string; source?: string; data: Record<string, string> }) {
    if (this.seen.has(envelope.id)) return "duplicate";
    this.seen.add(envelope.id);
    const data = envelope.data;
    const source = envelope.source || "external";
    if (envelope.type === "booking.upsert") {
      const booking = this.snapshot.bookings.find((item) => item.id === data.id);
      if (booking) {
        const from = booking.status;
        if (from === "Cancelled" && data.status && data.status !== "Cancelled") {
          const unit = freeUnit(this.snapshot.bookings, this.snapshot.units, booking.room, booking.check_in, booking.check_out, booking.id);
          if (!unit) {
            this.log(booking.platform, "booking.rejected", `${source}: could not reinstate ${booking.id}, no room free`);
            return "rejected";
          }
          booking.room_unit = unit.id;
        }
        Object.assign(booking, data);
        this.log(booking.platform, "booking.updated", `${source}: booking ${booking.id} updated${data.status ? " (" + data.status + ")" : ""}`);
        if (data.status && data.status !== from) {
          this.emit("booking.status_changed", { booking_id: booking.id, platform: booking.platform, from, to: data.status, origin: source });
          if (data.status === "Cancelled" || from === "Cancelled") this.afterInventory(booking, data.status === "Cancelled" ? "cancelled" : "reinstated");
        }
      } else {
        void this.createBooking({ platform: data.platform || "Website", guest: data.guest || "Guest", room: data.room || ROOM_NAMES[0], check_in: data.check_in, check_out: data.check_out, guests: 1, ...data });
        return "queued";
      }
    } else if (envelope.type === "message.received") {
      this.snapshot.messages = [
        {
          id: "IN-" + rid(),
          platform: data.platform || "Website",
          booking_id: null,
          kind: "c",
          subject: data.subject || "Message",
          body: data.body || "",
          status: "open",
          assignee: "Unassigned",
          thread: [["g", data.body || ""]],
          received_at: new Date().toISOString(),
        },
        ...this.snapshot.messages,
      ];
      this.log(data.platform || "All channels", "message.received", `${source}: new message "${data.subject || ""}"`);
      this.emit("message.received", { message_id: "IN", platform: data.platform, subject: data.subject, origin: source });
    } else return "unsupported";
    return "applied";
  }

  async runDrill() {
    const today = dstr(Date.now());
    const scarce = scarcest(this.snapshot.bookings, this.snapshot.units, ROOM_NAMES, today, 3, true) || scarcest(this.snapshot.bookings, this.snapshot.units, ROOM_NAMES, today, 3, false);
    if (!scarce) return;
    const channels = [...OTAS, "Website"].filter((channel) => channel === "Website" || this.snapshot.connected[channel]).sort(() => Math.random() - 0.5);
    const count = Math.min(channels.length, Math.max(0, scarce.available) + 2);
    const requests = channels.slice(0, count).map((platform, index) => ({
      platform,
      guest: "Test guest " + (index + 1),
      room: scarce.type,
      check_in: scarce.day,
      check_out: dadd(scarce.day, 1),
      guests: 2,
      payment: "Unpaid",
      status: "Confirmed",
    }));
    const results = await Promise.all(requests.map((request) => this.createBooking(request)));
    this.snapshot.drill = {
      type: scarce.type,
      day: scarce.day,
      before: scarce.available,
      rows: results.map((result, index) => ({
        channel: requests[index].platform,
        ok: result.ok,
        unit: result.ok && result.booking ? result.booking.room_unit || "" : "",
        id: result.ok && result.booking ? result.booking.id : "",
      })),
    };
    const booked = results.filter((result) => result.ok).length;
    this.toast(`${booked} booked, ${results.length - booked} rejected. No double booking.`);
    this.publish();
  }

  clearDrill() {
    this.snapshot.drill = null;
    this.publish();
  }

  markReceived(id: string) {
    const payment = this.snapshot.payments.find((item) => item.id === id);
    if (!payment) return;
    payment.status = "received";
    payment.paid_at = new Date().toISOString();
    this.patch("payments", payment.id, { status: "received", paid_at: payment.paid_at });
    const booking = this.snapshot.bookings.find((item) => item.id === payment.booking_id);
    if (booking) {
      booking.payment = "Paid";
      this.patch("bookings", booking.id, { payment: "Paid" });
    }
    this.emit("payment.received", { payment_id: payment.id, booking_id: payment.booking_id, platform: payment.platform, amount: payment.amount, method: payment.method });
    this.log(payment.platform, "payment.received", `Payment ${payment.id} of ${money(payment.amount)} marked received (${payment.method})`);
    this.postChat("mgr", "InnSync", "system", `${STAFF[this.snapshot.role]} marked ${payment.id} (${payment.booking_id}, ${money(payment.amount)}) as received.`);
    this.toast("Marked received. Subscribed systems and the team chat were updated.");
    this.publish();
  }

  postCashSummary(text: string) {
    this.postChat("mgr", STAFF[this.snapshot.role], this.snapshot.role, text);
    this.toast("Summary posted to the Manager ↔ Finance chat.");
    this.publish();
  }

  sendChat(channel: string, text: string) {
    const body = text.trim();
    if (!body) return;
    const role = this.snapshot.role;
    this.postChat(channel, STAFF[role], role, body);
    this.publish();
    if (!this.snapshot.live && channel === "mgr") {
      const other = role === "Manager" ? "Finance" : "Manager";
      const replies = role === "Manager"
        ? ["Thanks, I will reconcile that today.", "Noted. I will check the payout and update you.", "Received. I will include it in the monthly report."]
        : ["Approved, please go ahead.", "Thanks Ruth. Let's go through it at the 3pm check-in.", "Good catch. Please follow up with the platform."];
      setTimeout(() => {
        this.postChat("mgr", STAFF[other], other, replies[Math.floor(Math.random() * replies.length)]);
        this.publish();
      }, 2500);
    }
  }

  private armTick() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), this.snapshot.live ? 10000 : 8000);
  }

  private async tick() {
    if (this.snapshot.live) {
      try {
        await this.loadRemote();
        this.publish();
      } catch {
        /* keep the last good copy */
      }
      return;
    }
    void this.pullInbound();
    const platforms = PLATFORMS.filter((platform) => platform !== "Walk-in");
    const platform = platforms[Math.floor(Math.random() * platforms.length)];
    const now = new Date().toISOString();
    if (Math.random() < 0.45) {
      const urgent = Math.random() < 0.5;
      const subject = urgent ? "Need a room ASAP – arriving today" : "Check-in and check-out times?";
      const body = urgent ? "Is a room available for tonight?" : "What time is check-in?";
      const id = "LIVE-" + ++this.messageSeq;
      this.snapshot.messages = [{ id, platform, booking_id: null, kind: urgent ? "u" : "c", subject, body, status: "open", assignee: "Unassigned", thread: [["g", body]], received_at: now }, ...this.snapshot.messages];
      this.emit("message.received", { message_id: id, platform, subject });
      this.log(platform, "message.received", "New message: " + subject);
      if (urgent) this.toast("New urgent message on " + platform + " (simulated)");
      this.publish();
      return;
    }
    const channels = [...OTAS, "Website"].filter((channel) => channel === "Website" || this.snapshot.connected[channel]);
    const channel = channels[Math.floor(Math.random() * channels.length)];
    const today = dstr(Date.now());
    const scarce = Math.random() < 0.4 ? scarcest(this.snapshot.bookings, this.snapshot.units, ROOM_NAMES, today, 3, false) : null;
    const type = scarce ? scarce.type : ROOM_NAMES[Math.floor(Math.random() * ROOM_NAMES.length)];
    const checkIn = scarce ? scarce.day : dadd(today, Math.floor(Math.random() * 8));
    const guest = ["Grace", "Brian", "Joan", "Samuel"][Math.floor(Math.random() * 4)] + " " + ["Mugisha", "Otieno", "Chen", "Patel"][Math.floor(Math.random() * 4)];
    const result = await this.createBooking({ platform: channel, guest, room: type, check_in: checkIn, check_out: dadd(checkIn, 1 + Math.floor(Math.random() * 2)), guests: 2, payment: "Unpaid", status: channel === "Website" ? "Pending" : "Confirmed" });
    if (!result.ok) this.toast("Overbooking prevented on " + channel + " (simulated)");
    this.publish();
  }
}

function readTheme(): HotelSnapshot["theme"] {
  try {
    const stored = localStorage.getItem("innsync-theme");
    if (stored === "light" || stored === "dark" || stored === "auto") return stored;
  } catch {
    /* private mode */
  }
  return "auto";
}

export function applyTheme(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const dark = theme === "dark" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

let engine: HotelEngine | null = null;

export function hotel() {
  if (!engine) engine = new HotelEngine();
  return engine;
}

export function channelsFor(role: Role) {
  return CHANNELS.filter((channel) => (channel.roles as readonly string[]).includes(role));
}
