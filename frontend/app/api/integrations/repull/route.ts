import { readMailbox } from "@/lib/integrations/mailbox-store";
import { disconnectRepull, repullAccountStatus, startRepullConnect } from "@/lib/integrations/repull";
import { NextResponse } from "next/server";

export async function GET() {
  const [repull, mailbox] = await Promise.all([repullAccountStatus(), readMailbox()]);
  return NextResponse.json({
    configured: repull.configured,
    accounts: {
      ...repull.accounts,
      email: mailbox.password ? "email" : "disconnected",
    },
    mailbox: mailbox.password ? { username: mailbox.username, host: mailbox.host } : null,
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const provider = body && typeof body.provider === "string" ? body.provider : "";
  const redirectUrl = body && typeof body.redirectUrl === "string" ? body.redirectUrl : "";
  let target: URL;
  try {
    target = new URL(redirectUrl);
  } catch {
    return NextResponse.json({ error: "Bad redirect" }, { status: 400 });
  }
  const origin = request.headers.get("origin");
  if (!origin || target.origin !== origin || target.pathname !== "/integrations") {
    return NextResponse.json({ error: "Bad redirect" }, { status: 400 });
  }
  const result = await startRepullConnect(provider, target.toString());
  if ("error" in result) return NextResponse.json(result, { status: 502 });
  return NextResponse.json(result);
}

export async function DELETE(request: Request) {
  const provider = new URL(request.url).searchParams.get("provider") || "";
  const ok = await disconnectRepull(provider);
  return NextResponse.json({ ok }, { status: ok ? 200 : 502 });
}
