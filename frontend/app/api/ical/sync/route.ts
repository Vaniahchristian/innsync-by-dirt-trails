import { writeStays, type StayBlock } from "@/lib/integrations/mailbox-store";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const stays = body && typeof body === "object" && Array.isArray((body as { stays?: unknown }).stays)
    ? (body as { stays: StayBlock[] }).stays.filter(isStay)
    : [];
  await writeStays(stays);
  return NextResponse.json({ ok: true, count: stays.length });
}

function isStay(value: StayBlock) {
  return Boolean(value && typeof value.id === "string" && typeof value.checkIn === "string" && typeof value.checkOut === "string");
}
