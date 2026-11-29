import { NextResponse } from "next/server";
import { supabaseConfig } from "@/lib/config";
import { staffSession } from "@/lib/auth/staff";

export async function GET() {
  const staff = await staffSession();
  return NextResponse.json({ staff }, { status: staff ? 200 : 401 });
}

export async function POST(request: Request) {
  if (!supabaseConfig.url || !supabaseConfig.key) return NextResponse.json({ error: "Sign-in is unavailable." }, { status: 503 });
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  const auth = await fetch(`${supabaseConfig.url}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: supabaseConfig.key, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(8000) });
  if (!auth.ok) return NextResponse.json({ error: "Could not sign in." }, { status: 401 });
  const session = await auth.json();
  const headers = { apikey: supabaseConfig.key, Authorization: `Bearer ${session.access_token}` };
  const membership = await fetch(`${supabaseConfig.url}/rest/v1/staff_users?user_id=eq.${encodeURIComponent(session.user.id)}&select=user_id`, { headers, signal: AbortSignal.timeout(5000) });
  if (!membership.ok || !(await membership.json()).length) return NextResponse.json({ error: "This account does not have InnSync staff access." }, { status: 403 });
  const response = NextResponse.json({ staff: { id: session.user.id, email: session.user.email } });
  response.cookies.set("innsync_staff_access", session.access_token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: Math.min(session.expires_in || 3600, 3600) });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete("innsync_staff_access");
  return response;
}
