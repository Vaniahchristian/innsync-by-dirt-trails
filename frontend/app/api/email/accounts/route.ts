import { verifyImapLogin } from "@/lib/integrations/imap";
import { addMailbox, listMailboxes, mailboxById, removeMailbox } from "@/lib/integrations/mailbox-store";
import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth/staff";

export async function GET() {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  return NextResponse.json({ accounts: await listMailboxes() });
}

export async function POST(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const host = String(body?.host || "").trim();
  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");
  const port = Number(body?.port || 993);
  const folder = String(body?.folder || "INBOX").trim() || "INBOX";
  if (!host || !username || !password || !Number.isInteger(port) || port < 1 || port > 65535) {
    return NextResponse.json({ error: "Enter a server, email, password and valid port." }, { status: 400 });
  }
  const accounts = await listMailboxes();
  if (accounts.some((account) => account.username.toLowerCase() === username.toLowerCase())) {
    return NextResponse.json({ error: "This email is already connected." }, { status: 409 });
  }
  const check = await verifyImapLogin({ host, port, username, password, folder });
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 502 });
  try {
    const account = await addMailbox({ host, port, username, password, folder });
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save this mailbox." }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!id || !await mailboxById(id)) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  await removeMailbox(id);
  return NextResponse.json({ ok: true });
}
