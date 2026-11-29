"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Highlight = { id: string; accountId: string; category: string; priority: string };

export function useEmailAlertCount() {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/email/triage", { cache: "no-store" });
      if (!response.ok) {
        setCount(0);
        return;
      }
      const data = await response.json();
      const rows: Highlight[] = Array.isArray(data.highlights) ? data.highlights : [];
      setCount(rows.filter((item) => ["booking", "inquiry", "cancellation", "urgent"].includes(item.category)).length);
    } catch {
      setCount(0);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return { count, refresh };
}

export function EmailAlertBell({ className }: { className?: string }) {
  const { count } = useEmailAlertCount();

  return (
    <Button variant="ghost" size="icon" asChild className={cn("relative", className)} aria-label={count ? `${count} email alerts` : "Email alerts"}>
      <Link href="/email">
        <Bell className="size-4" />
        {count > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
            {count > 9 ? "9+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}

export function EmailNavBadge({ className }: { className?: string }) {
  const { count } = useEmailAlertCount();
  if (!count) return null;
  return (
    <span className={cn("ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-semibold text-white", className)}>
      {count > 9 ? "9+" : count}
    </span>
  );
}
