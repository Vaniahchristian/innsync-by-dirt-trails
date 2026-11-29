import { mailboxById } from "@/lib/integrations/mailbox-store";
import { listImapInbox } from "@/lib/integrations/imap";
import { NextResponse } from "next/server";
import { staffSession } from "@/lib/auth/staff";

export async function GET(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const id = params.get("id") || "";
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.get("page") || "1", 10) || 1));
  const account = await mailboxById(id);
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  const result = await listImapInbox(10, account, page);
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
