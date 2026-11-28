const API = "https://api.repull.dev";

export const REPULL_ACCOUNTS = ["airbnb", "booking", "vrbo"] as const;
export type RepullAccount = (typeof REPULL_ACCOUNTS)[number];

export interface RepullStatus {
  configured: boolean;
  accounts: Record<RepullAccount, "connected" | "disconnected">;
}

interface ConnectionRow {
  provider?: string;
  platform?: string;
  type?: string;
  status?: string;
}

function headers() {
  const key = process.env.REPULL_API_KEY || "";
  if (!key) return null;
  return { Authorization: "Bearer " + key, Accept: "application/json" };
}

function accountId(row: ConnectionRow) {
  const name = `${row.provider || ""} ${row.platform || ""} ${row.type || ""}`.toLowerCase();
  if (name.includes("airbnb")) return "airbnb";
  if (name.includes("booking")) return "booking";
  if (name.includes("vrbo")) return "vrbo";
  return "";
}

export async function repullAccountStatus(): Promise<RepullStatus> {
  const accounts: RepullStatus["accounts"] = { airbnb: "disconnected", booking: "disconnected", vrbo: "disconnected" };
  const auth = headers();
  if (!auth) return { configured: false, accounts };
  const response = await fetch(API + "/v1/connect", { headers: auth, cache: "no-store" });
  if (!response.ok) return { configured: true, accounts };
  const body = await response.json();
  const rows: ConnectionRow[] = Array.isArray(body?.data) ? body.data : [];
  for (const row of rows) {
    const id = accountId(row);
    if (id && row.status === "active") accounts[id] = "connected";
  }
  return { configured: true, accounts };
}

export async function startRepullConnect(provider: string, redirectUrl: string) {
  const auth = headers();
  if (!auth) return { error: "Repull is not configured" };
  if (!REPULL_ACCOUNTS.includes(provider as RepullAccount)) return { error: "Unknown channel" };
  const response = await fetch(`${API}/v1/connect/${provider}`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify(provider === "airbnb" ? { redirectUrl, accessType: "full_access" } : { redirectUrl }),
  });
  const body = await response.json().catch(() => ({}));
  const url = typeof body.url === "string" ? body.url : typeof body.oauthUrl === "string" ? body.oauthUrl : "";
  if (!response.ok || !url) return { error: "Repull did not start the connection" };
  return { url };
}

export async function disconnectRepull(provider: string) {
  const auth = headers();
  if (!auth || !REPULL_ACCOUNTS.includes(provider as RepullAccount)) return false;
  const response = await fetch(`${API}/v1/connect/${provider}`, { method: "DELETE", headers: auth });
  return response.ok;
}
