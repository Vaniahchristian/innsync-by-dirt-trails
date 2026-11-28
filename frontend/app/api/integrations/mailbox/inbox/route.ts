import { listImapInbox } from "@/lib/integrations/imap";
import { NextResponse } from "next/server";

export async function GET() {
  const result = await listImapInbox();
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
