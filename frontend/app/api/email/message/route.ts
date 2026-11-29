import { staffSession } from "@/lib/auth/staff";
import { readImapMessage } from "@/lib/integrations/imap";
import { mailboxById } from "@/lib/integrations/mailbox-store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const accountId = params.get("account") || params.get("id") || "";
  const messageId = params.get("message") || "";
  if (!accountId || !messageId) {
    return NextResponse.json({ error: "account and message are required." }, { status: 400 });
  }
  const account = await mailboxById(accountId);
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  try {
    const message = await readImapMessage(account, messageId);
    if (!message) return NextResponse.json({ error: "Message not found." }, { status: 404 });
    return NextResponse.json({ message });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Could not open this message.",
    }, { status: 502 });
  }
}
