import { readStays, staysToIcs } from "@/lib/integrations/mailbox-store";
import { NextResponse } from "next/server";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const stays = await readStays(token);
  if (!stays) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(staysToIcs(stays), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": "inline; filename=innsync.ics",
    },
  });
}
