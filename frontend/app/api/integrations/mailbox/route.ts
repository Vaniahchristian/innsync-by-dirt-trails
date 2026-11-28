import { publicMailbox, readMailbox, writeMailbox, type MailMethod } from "@/lib/integrations/mailbox-store";
import { NextResponse } from "next/server";

const METHODS = new Set<MailMethod>(["imap", "forwarder", "workspace"]);

export async function GET() {
  const mailbox = await readMailbox();
  return NextResponse.json(publicMailbox(mailbox));
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ ok: false }, { status: 400 });
  const input = body as Record<string, unknown>;
  const method = METHODS.has(input.method as MailMethod) ? input.method as MailMethod : "imap";
  const mailbox = await writeMailbox({
    method,
    host: text(input.host) || undefined,
    port: Number(input.port) || undefined,
    username: text(input.username) || undefined,
    folder: text(input.folder) || undefined,
    password: text(input.password) || undefined,
  });
  return NextResponse.json({ ok: true, ...publicMailbox(mailbox) });
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
