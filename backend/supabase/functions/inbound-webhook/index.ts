// Receives signed events from other systems (a PMS, a website booking engine, a channel manager) and applies them.
// Envelope: { id, type, source, data }.  Types: booking.upsert, message.received
//   booking.upsert  new booking  -> goes through create_booking(): assigned a free room or rejected with HTTP 409
//                   existing id  -> updated (status change, dates, cancellation). Cancelling frees the room automatically.
// Signature: X-InnSync-Signature: t=<unix>,v1=<hmac_sha256("t.body", secret)>. A booking engine registered in booking_engines sends
// X-InnSync-Engine: <engine id> and signs with its own secret; other systems use the INBOUND_SECRET function secret.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sign(secret: string, body: string, t: number) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}.${body}`)));
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = await req.text();
  const m = /t=(\d+),v1=([0-9a-f]+)/.exec(req.headers.get("x-innsync-signature") ?? "");
  let secret = Deno.env.get("INBOUND_SECRET") ?? "";
  const engineId = req.headers.get("x-innsync-engine");
  if (engineId) { const { data } = await sb.from("booking_engines").select("secret").eq("id", engineId).maybeSingle(); if (data?.secret) secret = data.secret; }
  if (!secret || !m || Math.abs(Date.now() / 1000 - +m[1]) > 300 || m[2] !== await sign(secret, body, +m[1])) return json({ error: "bad signature" }, 401);

  const env = JSON.parse(body), d = env.data ?? {};
  const { error: dup } = await sb.from("inbound_events").insert({ idempotency_key: env.id, source: env.source, type: env.type });
  if (dup?.code === "23505") return json({ status: "duplicate" });

  if (env.type === "booking.upsert") {
    let existing = null;
    if (d.id) { const r = await sb.from("bookings").select("id").eq("id", d.id).maybeSingle(); existing = r.data; }
    if (existing) {
      const { error } = await sb.from("bookings").update(d).eq("id", d.id);
      if (error) {                                                           // e.g. reinstating or moving into a room that is taken
        await sb.from("activity").insert({ platform: d.platform ?? "All channels", type: "booking.rejected", text: `${env.source}: change to ${d.id} rejected (${error.message})` });
        return json({ status: "rejected", reason: error.code === "23P01" ? "no_availability" : "invalid" }, 409);
      }
    } else {
      const { error } = await sb.rpc("create_booking", {
        p_platform: d.platform ?? "Website", p_guest: d.guest, p_room: d.room, p_check_in: d.check_in, p_check_out: d.check_out,
        p_guests: d.guests ?? 1, p_payment: d.payment ?? "Unpaid", p_status: d.status ?? "Confirmed", p_amount: d.amount ?? null,
      });
      if (error) {
        await sb.from("activity").insert({ platform: d.platform ?? "All channels", type: "booking.rejected",
          text: `Overbooking prevented: ${env.source} asked for ${d.room} ${d.check_in} to ${d.check_out} but none is free. Request rejected and flagged.` });
        return json({ status: "rejected", reason: error.code === "PT409" ? "no_availability" : "invalid" }, error.code === "PT409" ? 409 : 400);
      }
    }
  } else if (env.type === "message.received") {
    await sb.from("messages").insert(d);
  } else return json({ error: "unsupported type" }, 422);
  await sb.from("activity").insert({ platform: d.platform ?? "All channels", type: env.type, text: `${env.source}: ${env.type}` });
  return json({ status: "applied" });
});
