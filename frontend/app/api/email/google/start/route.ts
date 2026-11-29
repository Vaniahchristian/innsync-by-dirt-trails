import { createGoogleOAuthState, googleAuthorizationUrl, googleOAuthConfigured } from "@/lib/integrations/google-mail-oauth";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  if (!googleOAuthConfigured()) {
    return NextResponse.json({ error: "Sign in with Google is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET." }, { status: 503 });
  }
  const origin = new URL(request.url).origin;
  const state = createGoogleOAuthState();
  const response = NextResponse.redirect(googleAuthorizationUrl(origin, state));
  response.cookies.set("innsync_google_oauth", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 15 * 60,
  });
  return response;
}
