import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth/staff";

export const runtime = "nodejs";

function endpoint() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.GEMINI_API_KEY;
  return url && key && secret ? { url: `${url}/functions/v1/assistant-query`, key, secret } : null;
}

export async function POST(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const config = endpoint();
  if (!config) return NextResponse.json({ error: "Assistant is not configured." }, { status: 503 });
  const body = await request.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim().slice(0, 1000) : "";
  const context = typeof body?.context === "string" ? body.context.slice(0, 24000) : "";
  if (!question || !context) return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
  try {
    const response = await fetch(config.url, { method: "POST", headers: { "Content-Type": "application/json", apikey: config.key,
      Authorization: `Bearer ${config.key}`, "x-innsync-ai-key": config.secret, "x-innsync-ai-model": process.env.GEMMA_MODEL || "gemini-3.5-flash-lite" }, body: JSON.stringify({ question, context }), signal: AbortSignal.timeout(12000) });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json({ error: "Could not start the assistant." }, { status: 502 });
  }
}

export async function GET(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const config = endpoint();
  if (!config) return NextResponse.json({ error: "Assistant is not configured." }, { status: 503 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid job ID." }, { status: 400 });
  try {
    const response = await fetch(`${config.url}?id=${encodeURIComponent(id)}`, { headers: { apikey: config.key,
      Authorization: `Bearer ${config.key}`, "x-innsync-ai-key": config.secret }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json({ error: "Could not check the answer." }, { status: 502 });
  }
}
