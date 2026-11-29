import { randomBytes } from "crypto";
import { supabaseConfig } from "@/lib/config";
import { decryptMailboxPassword, encryptMailboxPassword, mailboxCryptoReady } from "./mailbox-crypto";
import { dedupeKey } from "./gateway";
import type { ParsedOtaMail } from "./mail";

export type MailMethod = "imap" | "forwarder" | "workspace";
export type MailAuthType = "password" | "google_oauth";

export interface MailboxConfig {
  method: MailMethod;
  authType: MailAuthType;
  host: string;
  port: number;
  username: string;
  /** IMAP password, or Google refresh token when authType is google_oauth. */
  password: string;
  /** Short-lived Google access token for XOAUTH2 IMAP. Never stored. */
  accessToken?: string;
  folder: string;
  webhookSecret: string;
  icalToken: string;
}

export interface InboundMail {
  id: string;
  source: "imap" | "resend";
  platform: string;
  externalRef: string;
  guest: string;
  room: string;
  checkIn: string;
  checkOut: string;
  kind: ParsedOtaMail["kind"];
  status: "pending" | "applied";
}

export interface StayBlock {
  id: string;
  guest: string;
  room: string;
  checkIn: string;
  checkOut: string;
  status: string;
}

interface MailAccountRow {
  id: string;
  method: MailMethod;
  auth_type: MailAuthType;
  host: string;
  port: number;
  username: string;
  password_cipher: string;
  folder: string;
  webhook_secret: string;
  ical_token: string;
  is_primary: boolean;
}

const DEFAULTS: MailboxConfig = {
  method: "imap",
  authType: "password",
  host: "mail.khotels.ug",
  port: 993,
  username: "reservations@khotels.ug",
  password: "",
  folder: "INBOX",
  webhookSecret: "",
  icalToken: "",
};

function headers(prefer?: string) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseConfig.url || !serviceKey) throw new Error("Server mailbox storage is not configured.");
  return {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json",
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

async function rest<T>(path: string, init?: RequestInit & { prefer?: string }) {
  const response = await fetch(`${supabaseConfig.url}/rest/v1/${path}`, {
    ...init,
    headers: { ...headers(init?.prefer), ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(text || `Supabase mail store failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function fromRow(row: MailAccountRow): MailboxConfig & { id: string } {
  return {
    id: row.id,
    method: row.method,
    authType: row.auth_type || "password",
    host: row.host,
    port: row.port,
    username: row.username,
    password: row.password_cipher ? decryptMailboxPassword(row.password_cipher) : "",
    folder: row.folder,
    webhookSecret: row.webhook_secret,
    icalToken: row.ical_token,
  };
}

function toRow(config: MailboxConfig & { id: string; isPrimary?: boolean }): MailAccountRow {
  return {
    id: config.id,
    method: config.method,
    auth_type: config.authType || "password",
    host: config.host,
    port: config.port,
    username: config.username,
    password_cipher: config.password ? encryptMailboxPassword(config.password) : "",
    folder: config.folder,
    webhook_secret: config.webhookSecret,
    ical_token: config.icalToken,
    is_primary: Boolean(config.isPrimary),
  };
}

export function publicMailbox(config: MailboxConfig) {
  return {
    method: config.method,
    authType: config.authType || "password",
    host: config.host,
    port: config.port,
    username: config.username,
    folder: config.folder,
    passwordSet: Boolean(config.password),
    webhookPath: `/api/webhooks/resend/inbound?token=${config.webhookSecret}`,
    icalPath: `/api/ical/${config.icalToken}`,
  };
}

export async function listMailboxes() {
  const rows = await rest<MailAccountRow[]>("mail_accounts?select=*&order=created_at.asc");
  return rows.map((row) => {
    const config = fromRow(row);
    return { id: config.id, ...publicMailbox(config) };
  });
}

export async function addMailbox(input: Pick<MailboxConfig, "host" | "port" | "username" | "password" | "folder"> & { authType?: MailAuthType }) {
  if (!mailboxCryptoReady()) throw new Error("Set MAILBOX_SECRET before saving mailbox passwords.");
  if (!input.password) throw new Error("Enter the mailbox password.");
  const existing = await rest<MailAccountRow[]>("mail_accounts?select=id&limit=1");
  const config: MailboxConfig & { id: string } = {
    ...DEFAULTS,
    ...input,
    method: "imap",
    authType: input.authType || "password",
    id: randomBytes(12).toString("hex"),
    webhookSecret: randomBytes(18).toString("hex"),
    icalToken: randomBytes(18).toString("hex"),
  };
  const row = toRow({ ...config, isPrimary: existing.length === 0 });
  await rest("mail_accounts", { method: "POST", prefer: "return=minimal", body: JSON.stringify(row) });
  return { id: config.id, ...publicMailbox(config) };
}

/** Saves or replaces a Gmail mailbox connected through Sign in with Google. */
export async function upsertGoogleMailbox(input: { username: string; refreshToken: string }) {
  if (!mailboxCryptoReady()) throw new Error("Set MAILBOX_SECRET before saving mailbox credentials.");
  const username = input.username.trim().toLowerCase();
  const existing = await rest<MailAccountRow[]>(`mail_accounts?username=eq.${encodeURIComponent(username)}&select=*&limit=1`);
  if (existing[0]) {
    const current = fromRow(existing[0]);
    const next: MailboxConfig & { id: string } = {
      ...current,
      authType: "google_oauth",
      host: "imap.gmail.com",
      port: 993,
      folder: "INBOX",
      password: input.refreshToken,
    };
    await rest(`mail_accounts?id=eq.${encodeURIComponent(existing[0].id)}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: JSON.stringify(toRow({ ...next, isPrimary: existing[0].is_primary })),
    });
    return { id: existing[0].id, ...publicMailbox(next) };
  }
  return addMailbox({
    authType: "google_oauth",
    host: "imap.gmail.com",
    port: 993,
    username,
    password: input.refreshToken,
    folder: "INBOX",
  });
}

export async function removeMailbox(id: string) {
  const before = await rest<MailAccountRow[]>(`mail_accounts?id=eq.${encodeURIComponent(id)}&select=id`);
  if (!before.length) return false;
  await rest(`mail_accounts?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", prefer: "return=minimal" });
  const remaining = await rest<MailAccountRow[]>("mail_accounts?select=*&order=created_at.asc&limit=1");
  if (remaining[0] && !remaining[0].is_primary) {
    await rest(`mail_accounts?id=eq.${encodeURIComponent(remaining[0].id)}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: JSON.stringify({ is_primary: true }),
    });
  }
  return true;
}

export async function mailboxById(id: string) {
  const rows = await rest<MailAccountRow[]>(`mail_accounts?id=eq.${encodeURIComponent(id)}&select=*&limit=1`);
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function readMailbox() {
  const rows = await rest<MailAccountRow[]>("mail_accounts?select=*&order=is_primary.desc,created_at.asc&limit=1");
  if (rows[0]) return fromRow(rows[0]);
  if (process.env.IMAP_PASSWORD) {
    return {
      ...DEFAULTS,
      host: process.env.IMAP_HOST || DEFAULTS.host,
      port: Number(process.env.IMAP_PORT) || DEFAULTS.port,
      username: process.env.IMAP_USER || DEFAULTS.username,
      folder: process.env.IMAP_FOLDER || DEFAULTS.folder,
      password: process.env.IMAP_PASSWORD,
      webhookSecret: randomBytes(18).toString("hex"),
      icalToken: randomBytes(18).toString("hex"),
    };
  }
  return { ...DEFAULTS };
}

export async function writeMailbox(input: Partial<MailboxConfig> & { password?: string }) {
  if (!mailboxCryptoReady() && input.password) throw new Error("Set MAILBOX_SECRET before saving mailbox passwords.");
  const current = await readMailbox();
  const next: MailboxConfig = {
    ...current,
    ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
    port: Number(input.port) || current.port,
    password: input.password || current.password,
  };
  if (!next.webhookSecret) next.webhookSecret = randomBytes(18).toString("hex");
  if (!next.icalToken) next.icalToken = randomBytes(18).toString("hex");

  const existing = await rest<MailAccountRow[]>("mail_accounts?is_primary=eq.true&select=*&limit=1");
  const id = existing[0]?.id || randomBytes(12).toString("hex");
  const row = toRow({ ...next, id, isPrimary: true });
  if (!input.password && existing[0]?.password_cipher) row.password_cipher = existing[0].password_cipher;
  if (existing[0]) {
    await rest(`mail_accounts?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify(row) });
  } else {
    await rest("mail_accounts", { method: "POST", prefer: "return=minimal", body: JSON.stringify(row) });
  }
  return { ...next, password: row.password_cipher ? decryptMailboxPassword(row.password_cipher) : "" };
}

export async function enqueueMail(source: "imap" | "resend", mail: ParsedOtaMail) {
  const key = dedupeKey({
    source,
    platform: mail.platform,
    externalRef: mail.externalRef,
    eventId: mail.eventId,
    kind: mail.kind,
  });
  const seen = await rest<Array<{ dedupe_key: string }>>(`mail_seen?dedupe_key=eq.${encodeURIComponent(key)}&select=dedupe_key&limit=1`);
  if (seen.length) return { status: "duplicate" as const };
  await rest("mail_seen", { method: "POST", prefer: "return=minimal", body: JSON.stringify({ dedupe_key: key }) });
  await rest("mail_inbound", {
    method: "POST",
    prefer: "return=minimal",
    body: JSON.stringify({
      id: mail.eventId.slice(0, 80),
      source,
      platform: mail.platform,
      external_ref: mail.externalRef,
      guest: mail.guest,
      room: mail.room,
      check_in: mail.checkIn,
      check_out: mail.checkOut,
      kind: mail.kind,
      status: "pending",
    }),
  });
  return { status: "queued" as const };
}

export async function pendingMail() {
  const rows = await rest<Array<{
    id: string; source: "imap" | "resend"; platform: string; external_ref: string; guest: string;
    room: string; check_in: string; check_out: string; kind: ParsedOtaMail["kind"]; status: "pending" | "applied";
  }>>("mail_inbound?status=eq.pending&select=*&order=created_at.desc");
  return rows.map((row) => ({
    id: row.id,
    source: row.source,
    platform: row.platform,
    externalRef: row.external_ref,
    guest: row.guest,
    room: row.room,
    checkIn: row.check_in,
    checkOut: row.check_out,
    kind: row.kind,
    status: row.status,
  })) satisfies InboundMail[];
}

export async function ackMail(ids: string[]) {
  if (!ids.length) return;
  await rest(`mail_inbound?id=in.(${ids.map(encodeURIComponent).join(",")})`, {
    method: "PATCH",
    prefer: "return=minimal",
    body: JSON.stringify({ status: "applied" }),
  });
}

export async function writeStays(stays: StayBlock[]) {
  await rest("mail_stays?id=not.is.null", { method: "DELETE", prefer: "return=minimal" });
  if (!stays.length) return;
  await rest("mail_stays", {
    method: "POST",
    prefer: "return=minimal",
    body: JSON.stringify(stays.map((stay) => ({
      id: stay.id,
      guest: stay.guest,
      room: stay.room,
      check_in: stay.checkIn,
      check_out: stay.checkOut,
      status: stay.status,
    }))),
  });
}

export async function readStays(token: string) {
  const accounts = await rest<MailAccountRow[]>(`mail_accounts?ical_token=eq.${encodeURIComponent(token)}&select=id&limit=1`);
  if (!accounts.length) return null;
  const rows = await rest<Array<{ id: string; guest: string; room: string; check_in: string; check_out: string; status: string }>>("mail_stays?select=*");
  return rows.map((row) => ({
    id: row.id,
    guest: row.guest,
    room: row.room,
    checkIn: row.check_in,
    checkOut: row.check_out,
    status: row.status,
  })) satisfies StayBlock[];
}

export function staysToIcs(stays: StayBlock[]) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//InnSync//Dirt Trails//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const stay of stays) {
    if (stay.status === "Cancelled" || !(stay.checkOut > stay.checkIn)) continue;
    lines.push("BEGIN:VEVENT", `UID:${stay.id}@khotels.ug`, `DTSTART;VALUE=DATE:${stay.checkIn.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${stay.checkOut.replace(/-/g, "")}`, `SUMMARY:${icsText(`${stay.guest} · ${stay.room}`)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function icsText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}
