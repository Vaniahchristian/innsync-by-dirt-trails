"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Highlight = {
  id: string;
  accountId: string;
  page: number;
  category: string;
  summary: string;
  priority: string;
};

const ACTIONABLE = new Set(["booking", "inquiry", "cancellation", "urgent"]);
const SEEN_KEY = "innsync-email-alerts-seen";
const CHANGE_EVENT = "innsync-email-alerts-change";

function alertKey(item: Pick<Highlight, "accountId" | "id">) {
  return `${item.accountId}:${item.id}`;
}

function readSeen(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.sessionStorage.getItem(SEEN_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((item) => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSeen(keys: Set<string>) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...keys]));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function badgeVariant(category: string): "default" | "success" | "warning" | "info" | "destructive" | "secondary" {
  if (category === "booking") return "info";
  if (category === "inquiry") return "warning";
  if (category === "cancellation" || category === "urgent") return "destructive";
  return "secondary";
}

export function useEmailAlerts() {
  const [alerts, setAlerts] = useState<Highlight[]>([]);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/email/triage", { cache: "no-store" });
      if (!response.ok) {
        setAlerts([]);
        setReady(true);
        return;
      }
      const data = await response.json();
      const rows: Highlight[] = Array.isArray(data.highlights) ? data.highlights : [];
      setAlerts(rows.filter((item) => ACTIONABLE.has(item.category)));
    } catch {
      setAlerts([]);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    setSeen(readSeen());
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    const onChange = () => setSeen(readSeen());
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [refresh]);

  const unseen = alerts.filter((item) => !seen.has(alertKey(item)));
  const count = unseen.length;

  const markAllSeen = useCallback(() => {
    const next = readSeen();
    for (const item of alerts) next.add(alertKey(item));
    writeSeen(next);
    setSeen(next);
  }, [alerts]);

  return { alerts, unseen, count, ready, refresh, markAllSeen };
}

export function EmailAlertBell({ className }: { className?: string }) {
  const { alerts, unseen, count, markAllSeen } = useEmailAlerts();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    markAllSeen();
  }, [open, markAllSeen]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const preview = (open ? alerts : unseen).slice(0, 6);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="relative"
        aria-label={count ? `${count} unread email alerts` : "Email alerts"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="size-4" />
        {count > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
            {count > 9 ? "9+" : count}
          </span>
        ) : null}
      </Button>

      {open ? (
        <div className="absolute top-full right-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-border bg-background shadow-lg">
          <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2.5">
            <p className="text-sm font-medium">Email alerts</p>
            <Link href="/email" className="text-xs text-primary hover:underline" onClick={() => setOpen(false)}>
              Open inbox
            </Link>
          </div>
          {preview.length ? (
            <ul className="max-h-80 overflow-y-auto">
              {preview.map((item) => (
                <li key={alertKey(item)} className="border-b border-border last:border-b-0">
                  <Link
                    href={`/email?account=${encodeURIComponent(item.accountId)}&page=${item.page}&message=${encodeURIComponent(item.id)}`}
                    className="block px-3 py-2.5 hover:bg-muted/60"
                    onClick={() => setOpen(false)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={badgeVariant(item.category)}>{item.category}</Badge>
                      <span className="text-[11px] text-muted-foreground">{item.priority}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm">{item.summary || "Flagged message"}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-6 text-sm text-muted-foreground">No flagged booking or inquiry alerts.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function EmailNavBadge({ className }: { className?: string }) {
  const { count } = useEmailAlerts();
  if (!count) return null;
  return (
    <span className={cn("ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-white", className)}>
      {count > 9 ? "9+" : count}
    </span>
  );
}
