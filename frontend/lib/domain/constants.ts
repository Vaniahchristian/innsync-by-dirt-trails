import type { Platform } from "./types";

export interface PlatformBrand {
  letter: string;
  color: string;
  accent: string;
  features: string;
}

export const BRAND: Record<Platform, PlatformBrand> = {
  "Booking.com": {
    letter: "B.",
    color: "#0a3d91",
    accent: "#1b5be0",
    features: "Reservations, availability and rates, guest messages where the API allows",
  },
  Expedia: {
    letter: "E",
    color: "#f2b400",
    accent: "#f2b400",
    features: "Reservations, rates, availability, modifications and cancellations",
  },
  Rasaven: {
    letter: "R",
    color: "#0e8f83",
    accent: "#0e8f83",
    features: "Bookings and inventory through Rasaven's API or channel-manager access (access to be confirmed with Rasaven)",
  },
  "Trip.com": {
    letter: "T",
    color: "#2577e3",
    accent: "#2577e3",
    features: "Bookings and inventory through Trip.com's approved connectivity partner or API",
  },
  Website: {
    letter: "W",
    color: "#475569",
    accent: "#64748b",
    features: "Direct bookings from your own website through the InnSync widget or any booking engine that can send webhooks",
  },
  "Walk-in": {
    letter: "FD",
    color: "#7c4dd8",
    accent: "#7c4dd8",
    features: "Created at the front desk; uses the same availability check as every other channel",
  },
};

export const ROOM_SWATCHES = [
  "linear-gradient(135deg,#8a6f55,#d7c4a3)",
  "linear-gradient(135deg,#6b5a4a,#caa97b)",
  "linear-gradient(135deg,#3f5a6b,#9fb7c2)",
  "linear-gradient(135deg,#7a5a3f,#e0c9a0)",
];

export const EVENT_COLORS: Record<string, string> = {
  "booking.created": "var(--green)",
  "booking.confirmed": "var(--green)",
  "booking.updated": "var(--blue)",
  "booking.rejected": "var(--red)",
  "payment.received": "var(--green)",
  "booking.cancelled": "var(--red)",
  "message.received": "var(--amber)",
  "message.reply": "var(--blue)",
  "sync.success": "var(--blue)",
  "sync.failed": "var(--red)",
  "rate.updated": "var(--blue)",
  "availability.updated": "var(--blue)",
};

export const STAFF: Record<string, string> = {
  Manager: "Daniel Okello",
  Finance: "Ruth Nakato",
  "Front Desk": "Esther Mbabazi",
};

export const CHANNELS = [
  { id: "mgr", name: "Manager ↔ Finance", roles: ["Manager", "Finance"] },
  { id: "ops", name: "Daily operations", roles: ["Manager", "Finance", "Front Desk"] },
] as const;

export const NAV = [
  { href: "/", label: "Dashboard", icon: "▦", exact: true },
  { href: "/bookings", label: "Bookings", icon: "▤" },
  { href: "/messages", label: "Messages & Inquiries", icon: "✉" },
  { href: "/email", label: "Email", icon: "✉" },
  { href: "/rooms", label: "Room Availability", icon: "▭" },
  { href: "/calendar", label: "Calendar", icon: "▥" },
  { href: "/guests", label: "Guests", icon: "☺" },
  { href: "/cash", label: "Cash Flow", icon: "$" },
  { href: "/chat", label: "Team Chat", icon: "✎" },
  { href: "/integrations", label: "Accounts & Integrations", icon: "⇄" },
  { href: "/reports", label: "Reports", icon: "▲" },
  { href: "/webhooks", label: "API & Webhooks", icon: "⟲" },
  { href: "/settings", label: "Settings", icon: "⚙" },
] as const;
