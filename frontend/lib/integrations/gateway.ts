export const HOTEL_ID = "demo-hotel";

export type IntegrationSource = "repull" | "resend" | "imap" | "tripadvisor" | "website" | "walkin" | "ical";
export type IntegrationKind = "reservation" | "modification" | "cancellation" | "message" | "review" | "calendar";

export interface InboundEvent {
  hotelId?: string;
  source: IntegrationSource;
  platform: string;
  externalRef: string;
  eventId: string;
  kind: IntegrationKind;
  guest?: string;
  room?: string;
  checkIn?: string;
  checkOut?: string;
}

export interface PipelineResult {
  source: IntegrationSource;
  platform: string;
  externalRef: string;
  status: "normalized" | "duplicate" | "failed";
  error?: string;
}

const BOOKING_KINDS = new Set<IntegrationKind>(["reservation", "modification", "cancellation"]);

/** Same hotel, platform and external reference is one booking, whichever source delivered it. */
export function dedupeKey(event: InboundEvent) {
  const hotel = (event.hotelId || HOTEL_ID).trim();
  const platform = event.platform.trim().toLowerCase();
  const ref = event.externalRef.trim();
  if (BOOKING_KINDS.has(event.kind)) return [hotel, platform, ref, event.kind].join(":");
  return [hotel, platform, ref, event.eventId.trim()].join(":");
}

export function ingest(seen: Set<string>, event: InboundEvent): PipelineResult {
  const base = { source: event.source, platform: event.platform.trim(), externalRef: event.externalRef.trim() };
  if (!base.platform || !base.externalRef || !event.eventId.trim()) {
    return { ...base, status: "failed", error: "Missing platform, booking reference or event id" };
  }
  const key = dedupeKey(event);
  if (seen.has(key)) return { ...base, status: "duplicate" };
  seen.add(key);
  return { ...base, status: "normalized" };
}

/** Repull is the primary OTA connector. It does not store InnSync's bookings. */
export function repullService(seen: Set<string>, event: Omit<InboundEvent, "source">) {
  return ingest(seen, { ...event, source: "repull" });
}

/** Resend receives OTA mail when Repull does not cover that channel. */
export function emailIngestionService(seen: Set<string>, event: Omit<InboundEvent, "source">) {
  return ingest(seen, { ...event, source: "resend" });
}

/** Polls the hotel mailbox (Gmail, Microsoft 365, or any IMAP account). */
export function imapSyncService(seen: Set<string>, event: Omit<InboundEvent, "source">) {
  return ingest(seen, { ...event, source: "imap" });
}

export function tripadvisorService(seen: Set<string>, event: Omit<InboundEvent, "source" | "kind">) {
  return ingest(seen, { ...event, source: "tripadvisor", kind: "review", platform: event.platform || "Tripadvisor" });
}

export function icalService(seen: Set<string>, event: Omit<InboundEvent, "source" | "kind">) {
  return ingest(seen, { ...event, source: "ical", kind: "calendar", platform: event.platform || "iCal" });
}
