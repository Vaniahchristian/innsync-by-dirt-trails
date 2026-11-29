import { staffSession } from "@/lib/auth/staff";
import { getImapReplyTarget } from "@/lib/integrations/imap";
import { mailboxById } from "@/lib/integrations/mailbox-store";
import { sendMailboxReply } from "@/lib/integrations/smtp-send";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const accountId = typeof body?.accountId === "string" ? body.accountId : "";
  const messageId = typeof body?.messageId === "string" ? body.messageId : "";
  const draft = typeof body?.body === "string" ? body.body.trim() : "";
  if (!accountId || !messageId || !draft) {
    return NextResponse.json({ error: "accountId, messageId, and approved body are required." }, { status: 400 });
  }
  if (draft.length > 5000) {
    return NextResponse.json({ error: "Reply is too long." }, { status: 400 });
  }

  const account = await mailboxById(accountId);
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });

  try {
    const target = await getImapReplyTarget(account, messageId);
    if (!target) return NextResponse.json({ error: "Could not find that message to reply to." }, { status: 404 });
    await sendMailboxReply(account, {
      to: target.to,
      subject: target.subject,
      text: draft,
      inReplyTo: target.messageId || undefined,
      references: target.references || undefined,
    });
    return NextResponse.json({ ok: true, to: target.to });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send the reply.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
