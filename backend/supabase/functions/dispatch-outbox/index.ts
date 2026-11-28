// Delivers queued outbox rows to each subscribed system with an HMAC signature, retrying with backoff.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sign(secret: string, body: string, t: number) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}.${body}`)));
}
Deno.serve(async () => {
  const { data: rows } = await sb.from("outbox").select("*, endpoints(url,secret,active)")
    .in("status", ["pending", "retrying"]).lte("next_attempt_at", new Date().toISOString()).order("id").limit(50);
  let sent = 0;
  for (const o of rows ?? []) {
    const ep = o.endpoints;
    if (!ep?.active) { await sb.from("outbox").update({ status: "failed", last_error: "endpoint inactive" }).eq("id", o.id); continue; }
    const body = JSON.stringify(o.payload), t = Math.floor(Date.now() / 1000), attempts = o.attempts + 1;
    try {
      const r = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-InnSync-Event": o.event_type,
          "Idempotency-Key": o.idempotency_key,
          "X-InnSync-Signature": `t=${t},v1=${await sign(ep.secret, body, t)}`,
        },
        body, signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      await sb.from("outbox").update({ status: "delivered", attempts, delivered_at: new Date().toISOString(), last_error: null }).eq("id", o.id);
      sent++;
    } catch (e) {
      const dead = attempts >= 6;
      await sb.from("outbox").update({
        status: dead ? "failed" : "retrying", attempts, last_error: String(e),
        next_attempt_at: new Date(Date.now() + Math.min(3600, 30 * 2 ** attempts) * 1000).toISOString(),
      }).eq("id", o.id);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
});
