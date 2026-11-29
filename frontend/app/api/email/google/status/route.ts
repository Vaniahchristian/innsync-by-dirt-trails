import { googleOAuthConfigured } from "@/lib/integrations/google-mail-oauth";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ configured: googleOAuthConfigured() });
}
