export type IntegrationPath = "repull" | "email" | "dedicated";
export type IntegrationStatus = "connected" | "email" | "disconnected";

export interface IntegrationAccount {
  id: string;
  name: string;
  path: IntegrationPath;
  summary: string;
  status: IntegrationStatus;
  /** Status applied when a hotel turns this account on. */
  connectStatus: IntegrationStatus;
  builtIn: boolean;
}

/** What the hotel sees. Repull is the connector for the OTAs it supports. */
export const INTEGRATIONS: IntegrationAccount[] = [
  { id: "airbnb", name: "Airbnb", path: "repull", summary: "Reservations and supported guest messaging", status: "disconnected", connectStatus: "connected", builtIn: false },
  { id: "booking", name: "Booking.com", path: "repull", summary: "Reservations and availability", status: "disconnected", connectStatus: "connected", builtIn: false },
  { id: "vrbo", name: "Vrbo", path: "repull", summary: "Reservations, messages and calendar", status: "disconnected", connectStatus: "connected", builtIn: false },
  { id: "expedia", name: "Expedia", path: "email", summary: "Email booking notifications", status: "disconnected", connectStatus: "email", builtIn: false },
  { id: "tripadvisor", name: "Tripadvisor", path: "dedicated", summary: "Reviews and property content", status: "disconnected", connectStatus: "connected", builtIn: false },
  { id: "email", name: "Hotel Email", path: "email", summary: "IMAP / Gmail / Microsoft 365", status: "disconnected", connectStatus: "connected", builtIn: false },
  { id: "ical", name: "iCal", path: "dedicated", summary: "Calendar synchronization", status: "disconnected", connectStatus: "connected", builtIn: false },
  { id: "website", name: "Hotel website", path: "dedicated", summary: "InnSync booking engine", status: "connected", connectStatus: "connected", builtIn: true },
  { id: "walkin", name: "Walk-in", path: "dedicated", summary: "Front desk booking entry", status: "connected", connectStatus: "connected", builtIn: true },
];

export function defaultIntegrationState() {
  return Object.fromEntries(INTEGRATIONS.map((account) => [account.id, account.status]));
}

export function pathLabel(path: IntegrationPath) {
  if (path === "repull") return "Repull";
  if (path === "email") return "Email fallback";
  return "Direct";
}

export function statusLabel(status: string) {
  if (status === "email") return "Email connected";
  if (status === "connected") return "Connected";
  return "Not connected";
}
