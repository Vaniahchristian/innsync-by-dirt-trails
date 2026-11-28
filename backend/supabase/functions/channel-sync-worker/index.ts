// Pushes InnSync's availability to each booking platform. Run it every minute (see integration migration for the pg_cron snippet).
// It reads pending rows from sync_jobs, computes the TRUE availability from InnSync's own room list, sends it through the
// channel's connector, and records what the channel now holds in channel_inventory (used by the reconciliation check).
//
// IMPORTANT: the connectors below are adapters you must complete. Booking.com, Expedia and Trip.com only allow connections
// through their approved connectivity programmes or certified channel managers, and Rasaven's integration route has to be
// confirmed with Rasaven. Until a connector is configured, its jobs are marked failed with a clear message. They are never
// reported as sent.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
type Day = { day: string; available: number };
type Job = { id: number; channel: string; room_type: string; start_date: string; end_date: string; attempts: number };
type Connector = { push(job: Job, days: Day[]): Promise<void> };

// Generic JSON push for a channel manager or partner that accepts InnSync's format. Adapt the payload to the partner's real API.
function genericConnector(prefix: string): Connector {
  return {
    async push(job, days) {
      const url = Deno.env.get(`${prefix}_API_URL`), token = Deno.env.get(`${prefix}_API_TOKEN`);
      if (!url || !token) throw new Error(`${job.channel} connector not configured (set ${prefix}_API_URL and ${prefix}_API_TOKEN, then adapt push())`);
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ room_type: job.room_type, availability: days }), signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`${job.channel} responded HTTP ${r.status}`);
    },
  };
}
const CONNECTORS: Record<string, Connector> = {
  "Booking.com": genericConnector("BOOKINGCOM"),
  "Expedia": genericConnector("EXPEDIA"),
  "Rasaven": genericConnector("RASAVEN"),
  "Trip.com": genericConnector("TRIPCOM"),
};

Deno.serve(async () => {
  const { data: jobs } = await sb.from("sync_jobs").select("*").in("status", ["pending", "retrying"])
    .lte("next_attempt_at", new Date().toISOString()).order("id").limit(50);
  let done = 0, failed = 0;
  for (const j of (jobs ?? []) as Job[]) {
    const attempts = j.attempts + 1;
    try {
      const { data } = await sb.from("room_availability").select("day, available").eq("room_type", j.room_type)
        .gte("day", j.start_date).lt("day", j.end_date).order("day");
      const days: Day[] = data ?? [];
      const c = CONNECTORS[j.channel];
      if (!c) throw new Error("no connector for " + j.channel);
      await c.push(j, days);
      await sb.from("channel_inventory").upsert(days.map((d) => ({ channel: j.channel, room_type: j.room_type, day: d.day, available: d.available, reported_at: new Date().toISOString() })));
      await sb.from("sync_jobs").update({ status: "done", attempts, done_at: new Date().toISOString(), last_error: null }).eq("id", j.id);
      await sb.from("channels").update({ last_synced: new Date().toISOString() }).eq("id", j.channel);
      done++;
    } catch (e) {
      const dead = attempts >= 6; failed++;
      await sb.from("sync_jobs").update({ status: dead ? "failed" : "retrying", attempts, last_error: String(e),
        next_attempt_at: new Date(Date.now() + Math.min(3600, 30 * 2 ** attempts) * 1000).toISOString() }).eq("id", j.id);
    }
  }
  return new Response(JSON.stringify({ done, failed }), { headers: { "Content-Type": "application/json" } });
});
