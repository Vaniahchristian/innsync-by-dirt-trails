import { ROOMS } from "@/lib/domain/seed";
import type { IntegrationKind } from "./gateway";

const SENDERS: [RegExp, string][] = [
  [/booking\.com/i, "Booking.com"],
  [/expediapartnercentral\.com|expedia\./i, "Expedia"],
  [/agoda\.com/i, "Agoda"],
  [/safaribookings\.com/i, "SafariBookings"],
  [/airbnb\./i, "Airbnb"],
  [/vrbo\.|homeaway\./i, "Vrbo"],
];

export interface ParsedOtaMail {
  platform: string;
  externalRef: string;
  guest: string;
  room: string;
  checkIn: string;
  checkOut: string;
  kind: Extract<IntegrationKind, "reservation" | "modification" | "cancellation">;
  eventId: string;
}

export function parseOtaEmail(input: { from: string; subject: string; text: string; messageId: string }): ParsedOtaMail | null {
  const blob = `${input.from}\n${input.subject}\n${input.text}`;
  const platform = SENDERS.find(([pattern]) => pattern.test(input.from) || pattern.test(input.subject))?.[1];
  const externalRef = findRef(blob);
  const dates = findDates(blob);
  if (!platform || !externalRef || !dates) return null;
  const subject = input.subject || "";
  const kind = /cancel/i.test(subject) ? "cancellation" : /modif|amend|change/i.test(subject) ? "modification" : "reservation";
  return {
    platform,
    externalRef,
    guest: findGuest(blob),
    room: findRoom(blob),
    checkIn: dates[0],
    checkOut: dates[1],
    kind,
    eventId: input.messageId || externalRef,
  };
}

export function htmlToText(html: string) {
  return html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function findRef(blob: string) {
  const labeled = blob.match(/(?:confirmation|booking|reservation|itinerary|reference)(?:\s+(?:number|no\.?|code|id))?\s*[:#]?\s*([A-Z]*\d[A-Z0-9-]{3,})/i);
  if (labeled) return labeled[1].toUpperCase();
  const known = blob.match(/\b(?:BDC|EXP|RSV|TRP|WEB|WLK|HM)[- ]?\d{3,}\b/i);
  return known ? known[0].replace(/\s+/g, "").toUpperCase() : "";
}

function findGuest(blob: string) {
  const match = blob.match(/(?:guest(?:\s+name)?|booked by|reserved for)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{1,60})/i);
  return match ? match[1].trim() : "Guest";
}

function findRoom(blob: string) {
  const names = [...ROOMS.map((room) => room[0])].sort((a, b) => b.length - a.length);
  return names.find((name) => blob.toLowerCase().includes(name.toLowerCase())) || "Classic Room";
}

function findDates(blob: string): [string, string] | null {
  const iso = [...blob.matchAll(/\b(20\d{2}-\d{2}-\d{2})\b/g)].map((match) => match[0]);
  if (iso.length >= 2 && iso[1] > iso[0]) return [iso[0], iso[1]];
  if (iso.length === 1) return [iso[0], addDay(iso[0])];
  const named = [...blob.matchAll(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(20\d{2})\b/gi)];
  const days = named.map((match) => toIso(Number(match[1]), match[2], Number(match[3]))).filter(Boolean) as string[];
  if (days.length >= 2 && days[1] > days[0]) return [days[0], days[1]];
  if (days.length === 1) return [days[0], addDay(days[0])];
  return null;
}

function toIso(day: number, monthName: string, year: number) {
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(monthName.slice(0, 3).toLowerCase());
  if (month < 0 || day < 1 || day > 31) return "";
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDay(iso: string) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}
