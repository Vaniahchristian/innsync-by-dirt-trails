export type IntegrationPath = "repull" | "email";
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
  { id: "email", name: "Email inboxes", path: "email", summary: "Gmail, Microsoft 365, and other IMAP mailboxes", status: "disconnected", connectStatus: "connected", builtIn: false },
];

export const REPULL_PLATFORMS = INTEGRATIONS.filter((account) => account.path === "repull").map((account) => account.name);

export function defaultIntegrationState() {
  return Object.fromEntries(INTEGRATIONS.map((account) => [account.id, account.status]));
}

export function pathLabel(path: IntegrationPath) {
  if (path === "repull") return "Repull";
  if (path === "email") return "Email";
  return "Email";
}

export function statusLabel(status: string) {
  if (status === "email") return "Email connected";
  if (status === "connected") return "Connected";
  return "Not connected";
}
