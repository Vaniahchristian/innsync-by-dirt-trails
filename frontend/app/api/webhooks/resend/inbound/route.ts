import { enqueueMail, readMailbox } from "@/lib/integrations/mailbox-store";
import { htmlToText, parseOtaEmail } from "@/lib/integrations/mail";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const url = new URL(request.url);
  const mailbox = await readMailbox();
  const token = url.searchParams.get("token") || request.headers.get("x-webhook-token") || "";
  if (token !== mailbox.webhookSecret) {
    return NextResponse.json({ ok: false, error: "Unknown webhook token" }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const email = await emailFromPayload(body);
  if (!email) return NextResponse.json({ ok: false, error: "No email in the payload" }, { status: 400 });
  const mail = parseOtaEmail(email);
  if (!mail || !(mail.checkOut > mail.checkIn)) {
    return NextResponse.json({ ok: true, status: "ignored" });
  }
  const result = await enqueueMail("resend", mail);
  return NextResponse.json({ ok: true, status: result.status, platform: mail.platform, reference: mail.externalRef });
}

async function emailFromPayload(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  const data = record.data && typeof record.data === "object" ? record.data as Record<string, unknown> : record;
  let text = stringValue(data.text) || stringValue(record.text);
  const html = stringValue(data.html) || stringValue(record.html);
  if (!text && html) text = htmlToText(html);
  const emailId = stringValue(data.email_id) || stringValue(data.emailId);
  if (!text && emailId && process.env.RESEND_API_KEY) {
    const response = await fetch(`https://api.resend.com/emails/receiving/${emailId}`, {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    });
    if (response.ok) {
      const fetched = await response.json() as Record<string, unknown>;
      text = stringValue(fetched.text) || htmlToText(stringValue(fetched.html));
      return {
        from: stringValue(fetched.from) || stringValue(data.from),
        subject: stringValue(fetched.subject) || stringValue(data.subject),
        text,
        messageId: stringValue(fetched.message_id) || emailId,
      };
    }
  }
  if (!text) return null;
  return {
    from: stringValue(data.from) || stringValue(record.from),
    subject: stringValue(data.subject) || stringValue(record.subject),
    text,
    messageId: stringValue(data.messageId) || stringValue(data.email_id) || stringValue(record.messageId) || `resend-${Date.now()}`,
  };
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}
