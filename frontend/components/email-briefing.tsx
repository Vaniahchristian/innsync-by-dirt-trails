"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";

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

type FilterKey = "all" | "booking" | "inquiry" | "cancellation" | "urgent" | "high";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "booking", label: "Booking" },
  { key: "inquiry", label: "Inquiry" },
  { key: "cancellation", label: "Cancellation" },
  { key: "urgent", label: "Urgent" },
  { key: "high", label: "High priority" },
];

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
  const [filter, setFilter] = useState<FilterKey>("all");
  const [summarising, setSummarising] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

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
    setAiSummary(null);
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

  const actionable = useMemo(
    () => highlights.filter((item) => ["booking", "inquiry", "cancellation", "urgent"].includes(item.category)),
    [highlights],
  );

  const filtered = useMemo(() => {
    if (filter === "all") return actionable;
    if (filter === "high") return actionable.filter((item) => item.priority === "high");
    return actionable.filter((item) => item.category === filter);
  }, [actionable, filter]);

  const high = actionable.filter((item) => item.priority === "high").length;
  const bookings = actionable.filter((item) => item.category === "booking").length;
  const inquiries = actionable.filter((item) => item.category === "inquiry").length;

  async function summarise() {
    if (!filtered.length) {
      toast.error("No alerts to summarise with the current filter.");
      return;
    }
    setSummarising(true);
    try {
      const response = await fetch("/api/email/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alerts: filtered.map((item) => ({
            category: item.category,
            priority: item.priority,
            summary: item.summary,
          })),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Could not summarise alerts.");
      const summary = typeof data.summary === "string" ? data.summary.trim() : "";
      if (!summary) throw new Error("AI returned an empty summary.");
      setAiSummary(summary);
      toast.success("Alert summary ready");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not summarise alerts.");
    } finally {
      setSummarising(false);
    }
  }

  return (
    <Card data-tour-email-alerts>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="text-lg">Email alerts</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void summarise()} disabled={summarising || refreshing || !filtered.length}>
            {summarising ? "Summarising…" : "Summarise with AI"}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void refresh()} disabled={refreshing || summarising}>
            {refreshing ? "Refreshing…" : "Refresh alerts"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {!loaded ? <p className="text-sm text-muted-foreground">Loading email alerts…</p> : null}
        {loaded && actionable.length ? (
          <p className="text-sm text-muted-foreground">
            {actionable.length} flagged · {bookings} booking · {inquiries} inquiry
            {high ? ` · ${high} high priority` : ""}
          </p>
        ) : null}

        {loaded && actionable.length ? (
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <Button
                key={item.key}
                type="button"
                size="sm"
                variant={filter === item.key ? "default" : "outline"}
                className={cn("h-8", filter === item.key ? "" : "bg-background")}
                onClick={() => {
                  setFilter(item.key);
                  setAiSummary(null);
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>
        ) : null}

        {aiSummary ? (
          <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
            <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">AI summary</p>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{aiSummary}</pre>
          </div>
        ) : null}

        {loaded && !actionable.length ? (
          <p className="text-sm text-muted-foreground">
            No booking or inquiry alerts yet. Connect an inbox or refresh after new mail arrives.
          </p>
        ) : null}
        {loaded && actionable.length && !filtered.length ? (
          <p className="text-sm text-muted-foreground">No alerts match this filter.</p>
        ) : null}
        {filtered.map((item) => (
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
