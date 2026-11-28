import { pendingMail } from "@/lib/integrations/mailbox-store";
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(await pendingMail());
}
