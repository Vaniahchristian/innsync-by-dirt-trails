import { NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
  const token = request.cookies.get("innsync_staff_access")?.value;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !key) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  try {
    const headers = { apikey: key, Authorization: `Bearer ${token}` };
    const userResponse = await fetch(`${url}/auth/v1/user`, { headers, cache: "no-store" });
    if (!userResponse.ok) throw new Error("Invalid session");
    const user = await userResponse.json();
    const membership = await fetch(`${url}/rest/v1/staff_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`, { headers, cache: "no-store" });
    if (!membership.ok || !(await membership.json()).length) throw new Error("Not staff");
    return NextResponse.next();
  } catch {
    return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  }
}

export const config = {
  matcher: ["/api/email/:path*", "/api/integrations/mailbox/:path*", "/api/assistant"],
};
