"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Highlight = { id: string; accountId: string; page: number; category: string; summary: string; priority: string; analyzedAt: string };

export function EmailBriefing() {
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/email/triage", { cache: "no-store" });
    const result = response.ok ? await response.json() : { highlights: [] };
    setHighlights(Array.isArray(result.highlights) ? result.highlights : []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void refresh().catch(() => setLoaded(true));
    // Refresh is intentionally triggered once per mount; the Edge Function reuses recent jobs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/email/accounts");
      if (!response.ok) return;
      const result = await response.json();
      for (const account of (result.accounts || []).slice(0, 5)) {
        const started = await fetch("/api/email/triage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: account.id, page: 1 }) });
        if (!started.ok) continue;
        const job = await started.json();
        if (job.status === "pending" && job.id) {
          for (let attempt = 0; attempt < 45; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
            const check = await fetch(`/api/email/triage?id=${encodeURIComponent(job.id)}`, { cache: "no-store" });
            const state = await check.json();
            if (!check.ok || state.status !== "pending") break;
          }
        }
      }
      await load();
    } catch {
      setLoaded(true);
    } finally {
      setRefreshing(false);
    }
  }

  return <Card>
    <CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-lg">Email briefing</CardTitle><Button size="sm" variant="secondary" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? "Reviewing…" : "Review inboxes"}</Button></CardHeader>
    <CardContent className="space-y-3">
      {!loaded ? <p className="text-sm text-muted-foreground">Loading email highlights…</p> : null}
      {loaded && !highlights.length ? <p className="text-sm text-muted-foreground">No saved email highlights yet. Review connected inboxes to look for action items.</p> : null}
      {highlights.map((item) => <Link key={`${item.accountId}:${item.id}`} href={`/email?account=${encodeURIComponent(item.accountId)}&page=${item.page}&message=${encodeURIComponent(item.id)}`} className="block rounded-md border p-3 hover:bg-muted/50">
        <span className="text-xs font-medium uppercase text-muted-foreground">{item.category} · {item.priority} priority</span>
        <p className="mt-1 text-sm">{item.summary}</p>
      </Link>)}
    </CardContent>
  </Card>;
}
