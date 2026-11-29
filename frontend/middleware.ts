import { NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
  if (process.env.NODE_ENV === "development" && request.nextUrl.hostname === "localhost") return NextResponse.next();
  const isSignIn = request.nextUrl.pathname === "/sign-in";
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const token = request.cookies.get("innsync_staff_access")?.value;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const deny = () => {
    if (isSignIn) return NextResponse.next();
    if (isApi) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(signIn);
  };
  if (!token || !url || !key) return deny();
  try {
    const headers = { apikey: key, Authorization: `Bearer ${token}` };
    const userResponse = await fetch(`${url}/auth/v1/user`, { headers, cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!userResponse.ok) throw new Error("Invalid session");
    const user = await userResponse.json();
    const membership = await fetch(`${url}/rest/v1/staff_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id`, { headers, cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!membership.ok || !(await membership.json()).length) throw new Error("Not staff");
    if (isSignIn) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  } catch {
    return deny();
  }
}

export const config = {
  matcher: ["/", "/bookings/:path*", "/messages/:path*", "/email/:path*", "/rooms/:path*", "/calendar/:path*", "/guests/:path*", "/cash/:path*", "/integrations/:path*", "/reports/:path*", "/webhooks/:path*", "/settings/:path*", "/sign-in", "/api/email/:path*", "/api/integrations/mailbox/:path*", "/api/integrations/repull", "/api/assistant"],
};
