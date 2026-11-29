import {
  exchangeGoogleCode,
  googleAccountEmail,
  googleOAuthConfigured,
  verifyGoogleOAuthState,
} from "@/lib/integrations/google-mail-oauth";
import { upsertGoogleMailbox } from "@/lib/integrations/mailbox-store";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const fail = (message: string) => NextResponse.redirect(`${origin}/email?google=error&message=${encodeURIComponent(message)}`);

  if (!googleOAuthConfigured()) return fail("Sign in with Google is not configured.");

  const error = request.nextUrl.searchParams.get("error");
  if (error) return fail(error === "access_denied" ? "Google sign-in was cancelled." : `Google returned ${error}.`);

  const code = request.nextUrl.searchParams.get("code") || "";
  const state = request.nextUrl.searchParams.get("state") || "";
  const cookie = request.cookies.get("innsync_google_oauth")?.value || "";
  if (!code || !state || state !== cookie || !verifyGoogleOAuthState(state)) {
    return fail("Google sign-in expired. Try Connect with Google again.");
  }

  try {
    const tokens = await exchangeGoogleCode(origin, code);
    const email = await googleAccountEmail(tokens.accessToken);
    const account = await upsertGoogleMailbox({ username: email, refreshToken: tokens.refreshToken });
    const response = NextResponse.redirect(`${origin}/email?google=connected&id=${encodeURIComponent(account.id)}`);
    response.cookies.set("innsync_google_oauth", "", { httpOnly: true, path: "/", maxAge: 0 });
    return response;
  } catch (cause) {
    return fail(cause instanceof Error ? cause.message : "Google sign-in failed.");
  }
}
