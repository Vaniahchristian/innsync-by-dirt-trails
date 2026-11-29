import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const SCOPES = [
  "openid",
  "email",
  "https://mail.google.com/",
].join(" ");

export function googleOAuthConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function clientId() {
  const value = process.env.GOOGLE_CLIENT_ID || "";
  if (!value) throw new Error("Set GOOGLE_CLIENT_ID for Sign in with Google.");
  return value;
}

function clientSecret() {
  const value = process.env.GOOGLE_CLIENT_SECRET || "";
  if (!value) throw new Error("Set GOOGLE_CLIENT_SECRET for Sign in with Google.");
  return value;
}

function stateSecret() {
  return process.env.MAILBOX_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
}

export function googleRedirectUri(origin: string) {
  return `${origin.replace(/\/$/, "")}/api/email/google/callback`;
}

export function createGoogleOAuthState() {
  const nonce = randomBytes(16).toString("hex");
  const stamp = String(Date.now());
  const payload = `${nonce}.${stamp}`;
  const signature = createHmac("sha256", stateSecret()).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

export function verifyGoogleOAuthState(state: string) {
  const parts = state.split(".");
  if (parts.length !== 3) return false;
  const [nonce, stamp, signature] = parts;
  if (!nonce || !stamp || !signature) return false;
  const age = Date.now() - Number(stamp);
  if (!Number.isFinite(age) || age < 0 || age > 15 * 60 * 1000) return false;
  const expected = createHmac("sha256", stateSecret()).update(`${nonce}.${stamp}`).digest("hex");
  try {
    return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

export function googleAuthorizationUrl(origin: string, state: string) {
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: googleRedirectUri(origin),
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${params.toString()}`;
}

export async function exchangeGoogleCode(origin: string, code: string) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId(),
      client_secret: clientSecret(),
      redirect_uri: googleRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.refresh_token !== "string" || typeof body.access_token !== "string") {
    throw new Error(typeof body.error_description === "string" ? body.error_description : "Google did not return mail access tokens.");
  }
  return {
    accessToken: body.access_token as string,
    refreshToken: body.refresh_token as string,
    expiresIn: Number(body.expires_in) || 3600,
  };
}

export async function refreshGoogleAccessToken(refreshToken: string) {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId(),
      client_secret: clientSecret(),
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.access_token !== "string") {
    throw new Error(typeof body.error_description === "string" ? body.error_description : "Google could not refresh the mail token. Reconnect the Gmail account.");
  }
  return body.access_token as string;
}

export async function googleAccountEmail(accessToken: string) {
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.email !== "string") {
    throw new Error("Google did not return the signed-in email address.");
  }
  return body.email as string;
}
