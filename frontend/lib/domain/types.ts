export const PLATFORMS = ["Booking.com", "Expedia", "Rasaven", "Trip.com", "Website", "Walk-in"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const OTAS = ["Booking.com", "Expedia", "Rasaven", "Trip.com"] as const;
export type Ota = (typeof OTAS)[number];

export const ROLES = ["Manager", "Finance", "Front Desk"] as const;
export type Role = (typeof ROLES)[number];

export const THEMES = ["auto", "light", "dark"] as const;
export type ThemeMode = (typeof THEMES)[number];

export const BOOKING_STATUSES = ["Pending", "Confirmed", "Checked In", "Checked Out", "Cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const OUTBOUND_EVENTS = [
  "booking.created",
  "booking.status_changed",
  "availability.changed",
  "message.received",
  "message.replied",
  "payment.received",
] as const;
export type OutboundEvent = (typeof OUTBOUND_EVENTS)[number];

export interface RoomType {
  name: string;
  rate: number;
}

export interface RoomUnit {
  id: string;
  type: string;
}

export interface Booking {
  [key: string]: unknown;
  id: string;
  platform: string;
  guest: string;
  room: string;
  room_unit: string | null;
  check_in: string;
  check_out: string;
  guests: number;
  amount: number;
  status: string;
  payment: string;
  eta: string;
  created_at: string;
}

export interface GuestMessage {
  id: string;
  platform: string;
  booking_id: string | null;
  kind: "u" | "c";
  subject: string;
  body: string;
  status: "open" | "resolved";
  assignee: string;
  thread: [string, string][];
  received_at: string;
}

export interface Activity {
  id: number | string;
  platform: string;
  type: string;
  text: string;
  created_at: string;
}

export interface Payment {
  [key: string]: unknown;
  id: string;
  booking_id: string;
  platform: string;
  amount: number;
  method: string;
  status: "received" | "pending" | "refunded" | string;
  paid_at: string | null;
  due_at: string | null;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  channel: string;
  role: string;
  sender: string;
  text: string;
  created_at: string;
}

export interface SyncJob {
  [key: string]: unknown;
  id: string;
  channel: string;
  room_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  done_at: string | null;
}

export interface ChannelInventory {
  channel: string;
  room_type: string;
  day: string;
  available: number;
  reported_at: string;
}

export interface BookingEngine {
  [key: string]: unknown;
  id: string;
  name: string;
  url: string;
  method: "widget" | "webhook" | "api" | string;
  created_at: string;
}

export interface Endpoint {
  [key: string]: unknown;
  id: string;
  key: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  flaky?: boolean;
}

export interface OutboxItem {
  [key: string]: unknown;
  id: string;
  endpoint_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
  delivered_at?: string;
}

export interface EngineNotice {
  name: string;
  method: string;
  id: string;
  secret: string | null;
  endpoint: string;
}

export interface DrillResult {
  type: string;
  day: string;
  before: number;
  rows: { channel: string; ok: boolean; unit: string; id: string }[];
}

export interface Prefs {
  auto: boolean;
  mfa: boolean;
  alerts: boolean;
}

export interface NewBooking {
  platform: string;
  guest: string;
  room: string;
  check_in: string;
  check_out: string;
  guests?: number;
  payment?: string;
  method?: string;
  status?: string;
  eta?: string;
  id?: string;
}

export interface BookingResult {
  ok: boolean;
  reason?: string;
  booking?: Booking;
}

export interface IntegrationEventRecord {
  [key: string]: unknown;
  id: string;
  source: string;
  platform: string;
  externalRef: string;
  status: string;
  received_at: string;
}

export interface HotelSnapshot {
  ready: boolean;
  live: boolean;
  bookings: Booking[];
  messages: GuestMessage[];
  activity: Activity[];
  payments: Payment[];
  chat: ChatMessage[];
  syncs: SyncJob[];
  channelInventory: ChannelInventory[];
  engines: BookingEngine[];
  endpoints: Endpoint[];
  outbox: OutboxItem[];
  units: RoomUnit[];
  connected: Record<string, boolean>;
  integrations: Record<string, string>;
  mailbox: { username: string; host: string } | null;
  integrationEvents: IntegrationEventRecord[];
  role: Role;
  theme: ThemeMode;
  prefs: Prefs;
  toast: string | null;
  endpointSecret: string | null;
  engineNotice: EngineNotice | null;
  drill: DrillResult | null;
  lastRead: Record<string, number>;
}
