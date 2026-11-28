// Public, read-only: free rooms and prices for a date range. Used by the website booking widget.
// GET /functions/v1/availability?from=2026-12-01&to=2026-12-04
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { cors, json } from "../_shared/cors.ts";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const u = new URL(req.url), from = u.searchParams.get("from") ?? "", to = u.searchParams.get("to") ?? "";
  const ok = /^\d{4}-\d{2}-\d{2}$/;
  if (!ok.test(from) || !ok.test(to) || to <= from) return json({ error: "invalid_dates" }, 400);
  const nights = Math.round((+new Date(to) - +new Date(from)) / 864e5);
  if (nights > 30) return json({ error: "stay_too_long" }, 400);
  const { data, error } = await sb.rpc("availability_range", { p_from: from, p_to: to });
  if (error) return json({ error: "unavailable" }, 500);
  return json({ from, to, nights, rooms: (data ?? []).map((r: any) => ({ room_type: r.room_type, available: r.available, rate: r.rate, total_price: r.rate * nights })) });
});
