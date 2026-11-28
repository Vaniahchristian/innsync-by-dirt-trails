import { pollCpanelImapInbox } from "@/lib/integrations/imap";
import { NextResponse } from "next/server";

export async function POST() {
  const result = await pollCpanelImapInbox();
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
