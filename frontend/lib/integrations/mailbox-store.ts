import { randomBytes } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { dedupeKey } from "./gateway";
import type { ParsedOtaMail } from "./mail";

export type MailMethod = "imap" | "forwarder" | "workspace";

export interface MailboxConfig {
  method: MailMethod;
  host: string;
  port: number;
  username: string;
  password: string;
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

interface MailboxFile {
  mailbox: MailboxConfig;
  mailboxes?: Array<MailboxConfig & { id: string }>;
  seen: string[];
  inbound: InboundMail[];
  stays: StayBlock[];
}

const FILE = path.join(process.cwd(), ".data", "mailbox.json");

const DEFAULTS: MailboxConfig = {
  method: "imap",
  host: "mail.khotels.ug",
  port: 993,
  username: "reservations@khotels.ug",
  password: "",
  folder: "INBOX",
  webhookSecret: "",
  icalToken: "",
};

let chain: Promise<unknown> = Promise.resolve();

function withFile<T>(task: (data: MailboxFile) => Promise<T> | T) {
  const run = chain.then(async () => task(await awaitRead()));
  chain = run.then(() => undefined, () => undefined);
  return run;
}

async function awaitRead() {
  try {
    const raw = await readFile(FILE, "utf8");
    return normalize(JSON.parse(raw) as MailboxFile);
  } catch {
    return normalize({ mailbox: { ...DEFAULTS }, seen: [], inbound: [], stays: [] });
  }
}

function normalize(data: MailboxFile): MailboxFile {
  const mailbox = { ...DEFAULTS, ...data.mailbox };
  if (!mailbox.webhookSecret) mailbox.webhookSecret = randomBytes(18).toString("hex");
  if (!mailbox.icalToken) mailbox.icalToken = randomBytes(18).toString("hex");
  if (!mailbox.password && process.env.IMAP_PASSWORD) mailbox.password = process.env.IMAP_PASSWORD;
  if (process.env.IMAP_HOST && mailbox.host === DEFAULTS.host) mailbox.host = process.env.IMAP_HOST;
  if (process.env.IMAP_USER && mailbox.username === DEFAULTS.username) mailbox.username = process.env.IMAP_USER;
  if (process.env.IMAP_FOLDER) mailbox.folder = mailbox.folder || process.env.IMAP_FOLDER;
  const port = Number(process.env.IMAP_PORT);
  if (port && mailbox.port === DEFAULTS.port) mailbox.port = port;
  const mailboxes = data.mailboxes || (mailbox.password ? [{ ...mailbox, id: "primary" }] : []);
  return { mailbox, mailboxes, seen: data.seen || [], inbound: data.inbound || [], stays: data.stays || [] };
}

async function save(data: MailboxFile) {
  await mkdir(path.dirname(FILE), { recursive: true });
  const stored: MailboxFile = {
    ...data,
    mailbox: { ...data.mailbox, password: data.mailbox.password },
  };
  await writeFile(FILE, JSON.stringify(stored, null, 2), "utf8");
}

export function publicMailbox(config: MailboxConfig) {
  return {
    method: config.method,
    host: config.host,
    port: config.port,
    username: config.username,
    folder: config.folder,
    passwordSet: Boolean(config.password),
    webhookPath: `/api/webhooks/resend/inbound?token=${config.webhookSecret}`,
    icalPath: `/api/ical/${config.icalToken}`,
  };
}

export async function readMailbox() {
  return withFile(async (data) => {
    await save(data);
    return data.mailbox;
  });
}

export async function listMailboxes() {
  return withFile(async (data) => (data.mailboxes || []).map(({ id, ...config }) => ({ id, ...publicMailbox(config) })));
}

export async function addMailbox(input: Pick<MailboxConfig, "host" | "port" | "username" | "password" | "folder">) {
  return withFile(async (data) => {
    const config: MailboxConfig & { id: string } = {
      ...DEFAULTS, ...input, method: "imap", id: randomBytes(12).toString("hex"),
      webhookSecret: randomBytes(18).toString("hex"), icalToken: randomBytes(18).toString("hex"),
    };
    data.mailboxes ||= [];
    data.mailboxes.push(config);
    await save(data);
    return { id: config.id, ...publicMailbox(config) };
  });
}

export async function removeMailbox(id: string) {
  return withFile(async (data) => {
    const before = data.mailboxes?.length || 0;
    data.mailboxes = (data.mailboxes || []).filter((mailbox) => mailbox.id !== id);
    if (data.mailboxes.length === before) return false;
    await save(data);
    return true;
  });
}

export async function mailboxById(id: string) {
  return withFile(async (data) => (data.mailboxes || []).find((mailbox) => mailbox.id === id) || null);
}

export async function writeMailbox(input: Partial<MailboxConfig> & { password?: string }) {
  return withFile(async (data) => {
    const patch = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as Partial<MailboxConfig>;
    const next = { ...data.mailbox, ...patch, port: Number(patch.port) || data.mailbox.port };
    if (!patch.password) next.password = data.mailbox.password;
    data.mailbox = next;
    await save(data);
    return data.mailbox;
  });
}

export async function enqueueMail(source: "imap" | "resend", mail: ParsedOtaMail) {
  return withFile(async (data) => {
    const key = dedupeKey({
      source,
      platform: mail.platform,
      externalRef: mail.externalRef,
      eventId: mail.eventId,
      kind: mail.kind,
    });
    if (data.seen.includes(key)) return { status: "duplicate" as const };
    data.seen.push(key);
    data.inbound.unshift({
      id: mail.eventId.slice(0, 80),
      source,
      platform: mail.platform,
      externalRef: mail.externalRef,
      guest: mail.guest,
      room: mail.room,
      checkIn: mail.checkIn,
      checkOut: mail.checkOut,
      kind: mail.kind,
      status: "pending",
    });
    data.inbound = data.inbound.slice(0, 100);
    await save(data);
    return { status: "queued" as const };
  });
}

export async function pendingMail() {
  return withFile(async (data) => data.inbound.filter((item) => item.status === "pending"));
}

export async function ackMail(ids: string[]) {
  return withFile(async (data) => {
    const wanted = new Set(ids);
    data.inbound = data.inbound.map((item) => wanted.has(item.id) ? { ...item, status: "applied" } : item);
    await save(data);
  });
}

export async function writeStays(stays: StayBlock[]) {
  return withFile(async (data) => {
    data.stays = stays;
    await save(data);
  });
}

export async function readStays(token: string) {
  return withFile(async (data) => {
    if (token !== data.mailbox.icalToken) return null;
    return data.stays;
  });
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
