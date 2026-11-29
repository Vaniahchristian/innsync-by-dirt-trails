import { mailboxById } from "@/lib/integrations/mailbox-store";
import { readImapPageForTriage } from "@/lib/integrations/imap";
import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth/staff";

export const runtime = "nodejs";

function endpoint() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.GEMINI_API_KEY;
  if (!url || !key || !secret) return null;
  return { url: `${url}/functions/v1/email-triage`, key, secret, model: process.env.GEMMA_MODEL || "gemini-3.5-flash-lite" };
}

export async function POST(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const config = endpoint();
  if (!config) return NextResponse.json({ error: "Email triage is not configured." }, { status: 503 });
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  const page = Math.max(1, Math.min(10000, Number(body?.page) || 1));
  const account = await mailboxById(id);
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  try {
    const emails = await readImapPageForTriage(account, page);
    if (!emails.length) return NextResponse.json({ highlights: [], status: "complete" });
    const response = await fetch(config.url, { method: "POST", headers: { "Content-Type": "application/json",
      apikey: config.key, Authorization: `Bearer ${config.key}`, "x-innsync-ai-key": config.secret, "x-innsync-ai-model": config.model },
      body: JSON.stringify({ emails, accountId: id, page }), signal: AbortSignal.timeout(12000) });
    const result = await response.json().catch(() => ({}));
    return NextResponse.json(result, { status: response.status });
  } catch {
    return NextResponse.json({ error: "Could not start email analysis." }, { status: 502 });
  }
}

export async function GET(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const config = endpoint();
  if (!config) return NextResponse.json({ error: "Email triage is not configured." }, { status: 503 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!id) {
    try {
      const response = await fetch(`${config.url}?recent=1`, { headers: { apikey: config.key,
        Authorization: `Bearer ${config.key}`, "x-innsync-ai-key": config.secret }, cache: "no-store", signal: AbortSignal.timeout(8000) });
      return NextResponse.json(await response.json(), { status: response.status });
    } catch {
      return NextResponse.json({ error: "Could not load email briefing." }, { status: 502 });
    }
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid job ID." }, { status: 400 });
  try {
    const response = await fetch(`${config.url}?id=${encodeURIComponent(id)}`, { headers: { apikey: config.key,
      Authorization: `Bearer ${config.key}`, "x-innsync-ai-key": config.secret }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json({ error: "Could not check email analysis." }, { status: 502 });
  }
}
