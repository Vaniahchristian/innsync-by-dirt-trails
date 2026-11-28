// Public: a guest books from your website. Goes through create_booking(), so it can never double-book a room.
// POST /functions/v1/book  { room, check_in, check_out, guest, guests, phone, email }
// The booking is created as Pending (it holds the room). Confirm it once payment arrives, or change p_status below.
// Before production: add bot protection (for example Cloudflare Turnstile) and rate limiting in front of this function.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, json } from "../_shared/cors.ts";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ok = /^\d{4}-\d{2}-\d{2}$/;
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (b.website) return json({ ok: true, ref: "OK" });                       // honeypot field: bots fill it in
  const guest = String(b.guest ?? "").trim().slice(0, 80), phone = String(b.phone ?? "").trim().slice(0, 30), email = String(b.email ?? "").trim().slice(0, 120);
  const guests = Math.max(1, Math.min(10, Number(b.guests) || 1));
  if (guest.length < 2 || (!phone && !email) || (email && !/^\S+@\S+\.\S+$/.test(email))) return json({ error: "invalid_guest_details" }, 400);
  if (!ok.test(b.check_in ?? "") || !ok.test(b.check_out ?? "") || b.check_out <= b.check_in) return json({ error: "invalid_dates" }, 400);
  if (b.check_in < new Date().toISOString().slice(0, 10)) return json({ error: "date_in_past" }, 400);
  if (Math.round((+new Date(b.check_out) - +new Date(b.check_in)) / 864e5) > 30) return json({ error: "stay_too_long" }, 400);
  const { data, error } = await sb.rpc("create_booking", {
    p_platform: "Website", p_guest: guest, p_room: String(b.room ?? ""), p_check_in: b.check_in, p_check_out: b.check_out,
    p_guests: guests, p_payment: "Unpaid", p_status: "Pending", p_phone: phone || null, p_email: email || null,
  });
  if (error) {
    if (error.code === "PT409") return json({ ok: false, error: "no_availability" }, 409);
    return json({ ok: false, error: "booking_failed" }, 400);
  }
  return json({ ok: true, ref: data.id, room_type: data.room, check_in: data.check_in, check_out: data.check_out, amount: data.amount });
});
