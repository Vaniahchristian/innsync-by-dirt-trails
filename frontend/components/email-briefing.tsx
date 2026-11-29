"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Highlight = {
  id: string;
  accountId: string;
  page: number;
  category: string;
  summary: string;
  priority: string;
  analyzedAt: string;
  draftReply?: string;
};

function badgeVariant(category: string): "default" | "success" | "warning" | "info" | "destructive" | "secondary" {
  if (category === "booking") return "info";
  if (category === "inquiry") return "warning";
  if (category === "cancellation" || category === "urgent") return "destructive";
  return "secondary";
}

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/email/accounts");
      if (!response.ok) return;
      const result = await response.json();
      for (const account of (result.accounts || []).slice(0, 5)) {
        const started = await fetch("/api/email/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: account.id, page: 1 }),
        });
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

  const actionable = highlights.filter((item) => ["booking", "inquiry", "cancellation", "urgent"].includes(item.category));
  const high = actionable.filter((item) => item.priority === "high").length;
  const bookings = actionable.filter((item) => item.category === "booking").length;
  const inquiries = actionable.filter((item) => item.category === "inquiry").length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-lg">Email alerts</CardTitle>
        <Button size="sm" variant="secondary" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? "Refreshing…" : "Refresh alerts"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {!loaded ? <p className="text-sm text-muted-foreground">Loading email alerts…</p> : null}
        {loaded && actionable.length ? (
          <p className="text-sm text-muted-foreground">
            {actionable.length} flagged · {bookings} booking · {inquiries} inquiry
            {high ? ` · ${high} high priority` : ""}
          </p>
        ) : null}
        {loaded && !actionable.length ? (
          <p className="text-sm text-muted-foreground">
            No booking or inquiry alerts yet. Connect an inbox or refresh after new mail arrives.
          </p>
        ) : null}
        {actionable.map((item) => (
          <Link
            key={`${item.accountId}:${item.id}`}
            href={`/email?account=${encodeURIComponent(item.accountId)}&page=${item.page}&message=${encodeURIComponent(item.id)}`}
            className="block rounded-md border p-3 hover:bg-muted/50"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={badgeVariant(item.category)}>{item.category}</Badge>
              <span className="text-xs text-muted-foreground">{item.priority} priority</span>
            </div>
            <p className="mt-1 text-sm">{item.summary}</p>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
