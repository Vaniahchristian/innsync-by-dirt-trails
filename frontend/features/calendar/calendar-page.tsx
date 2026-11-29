"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { monthName } from "@/lib/domain/format";
import { dstr } from "@/lib/domain/seed";
import type { Booking } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function startOfMonth(year: number, month: number) {
  return new Date(year, month, 1);
}

function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dayStats(bookings: Booking[], iso: string) {
  const arrivals = bookings.filter((booking) => booking.check_in === iso);
  const departures = bookings.filter((booking) => booking.check_out === iso);
  const staying = bookings.filter((booking) => booking.check_in < iso && booking.check_out > iso);
  return { arrivals, departures, staying, busy: arrivals.length + departures.length + staying.length };
}

export function CalendarPage() {
  const data = useHotel();
  const today = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }, []);
  const [cursor, setCursor] = useState(() => startOfMonth(today.getFullYear(), today.getMonth()));
  const [selected, setSelected] = useState(() => new Date(today));

  if (!data.ready) return <p className="text-sm text-muted-foreground">Loading the calendar…</p>;

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const count = daysInMonth(year, month);
  const offset = (startOfMonth(year, month).getDay() + 6) % 7;
  const active = data.bookings.filter((booking) => booking.status !== "Cancelled");
  const selectedIso = dstr(selected.getTime());
  const selectedStats = dayStats(active, selectedIso);
  const monthLabel = monthName(startOfMonth(year, month));

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1);
    setCursor(next);
    const clamped = Math.min(selected.getDate(), daysInMonth(next.getFullYear(), next.getMonth()));
    setSelected(new Date(next.getFullYear(), next.getMonth(), clamped));
  }

  function pickDay(date: number) {
    setSelected(new Date(year, month, date));
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <p className="text-sm text-muted-foreground">
            Arrivals, departures, and in-house stays across your rooms.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => {
            setCursor(startOfMonth(today.getFullYear(), today.getMonth()));
            setSelected(new Date(today));
          }}>
            Today
          </Button>
          <Button type="button" variant="outline" size="icon" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <p className="min-w-[9.5rem] text-center text-sm font-semibold tracking-tight">{monthLabel}</p>
          <Button type="button" variant="outline" size="icon" aria-label="Next month" onClick={() => shiftMonth(1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div data-tour-calendar className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.9fr)]">
        <section className="rounded-xl border border-border bg-card">
          <div className="grid grid-cols-7 border-b border-border">
            {WEEKDAYS.map((label) => (
              <div key={label} className="px-2 py-3 text-center text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                {label}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 auto-rows-[minmax(4.5rem,1fr)]">
            {Array.from({ length: offset }, (_, index) => (
              <div key={`pad-${index}`} className="border-b border-r border-border/70 bg-muted/20" />
            ))}
            {Array.from({ length: count }, (_, index) => {
              const date = index + 1;
              const cell = new Date(year, month, date);
              const iso = dstr(cell.getTime());
              const stats = dayStats(active, iso);
              const isToday = sameDay(cell, today);
              const isSelected = sameDay(cell, selected);
              const col = (offset + index) % 7;
              const isWeekend = col >= 5;

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => pickDay(date)}
                  className={cn(
                    "flex min-h-[4.5rem] flex-col items-start gap-2 border-b border-r border-border/70 px-2 py-2 text-left transition-colors hover:bg-accent/50",
                    isWeekend && "bg-muted/15",
                    isSelected && "bg-primary/8 ring-1 ring-inset ring-primary/40",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-7 items-center justify-center rounded-full text-sm font-medium",
                      isToday && !isSelected && "bg-foreground text-background",
                      isSelected && "bg-primary text-primary-foreground",
                      !isToday && !isSelected && "text-foreground",
                    )}
                  >
                    {date}
                  </span>
                  {stats.busy > 0 ? (
                    <div className="mt-auto flex w-full flex-col gap-1">
                      <div className="flex flex-wrap gap-1">
                        {stats.arrivals.length ? <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title={`${stats.arrivals.length} arrivals`} /> : null}
                        {stats.departures.length ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title={`${stats.departures.length} departures`} /> : null}
                        {stats.staying.length ? <span className="h-1.5 w-1.5 rounded-full bg-sky-500" title={`${stats.staying.length} in house`} /> : null}
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {stats.arrivals.length ? `${stats.arrivals.length} in` : ""}
                        {stats.arrivals.length && (stats.departures.length || stats.staying.length) ? " · " : ""}
                        {stats.departures.length ? `${stats.departures.length} out` : ""}
                        {stats.departures.length && stats.staying.length ? " · " : ""}
                        {stats.staying.length ? `${stats.staying.length} stay` : ""}
                      </p>
                    </div>
                  ) : null}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-4 border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Arrival</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Departure</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" /> In house</span>
          </div>
        </section>

        <aside className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {selected.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {selectedStats.busy
                ? `${selectedStats.arrivals.length} arrivals · ${selectedStats.departures.length} departures · ${selectedStats.staying.length} in house`
                : "No movement on this day."}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <StatChip label="Arrivals" value={selectedStats.arrivals.length} tone="emerald" />
            <StatChip label="Departures" value={selectedStats.departures.length} tone="amber" />
            <StatChip label="In house" value={selectedStats.staying.length} tone="sky" />
          </div>

          <DayGroup title="Arrivals" empty="No arrivals." bookings={selectedStats.arrivals} />
          <DayGroup title="Departures" empty="No departures." bookings={selectedStats.departures} />
          <DayGroup title="In house" empty="No stays in progress." bookings={selectedStats.staying} />
        </aside>
      </div>
    </div>
  );
}

function StatChip({ label, value, tone }: { label: string; value: number; tone: "emerald" | "amber" | "sky" }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn(
        "text-xl font-semibold tracking-tight",
        tone === "emerald" && "text-emerald-700",
        tone === "amber" && "text-amber-700",
        tone === "sky" && "text-sky-700",
      )}>{value}</p>
    </div>
  );
}

function DayGroup({ title, empty, bookings }: { title: string; empty: string; bookings: Booking[] }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Badge variant="secondary">{bookings.length}</Badge>
      </div>
      {bookings.length ? (
        <div className="divide-y rounded-lg border border-border">
          {bookings.map((booking) => (
            <Link key={booking.id} href={`/bookings?ref=${booking.id}`} className="block px-3 py-3 hover:bg-muted/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{booking.guest}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {booking.room}{booking.room_unit ? ` · ${booking.room_unit}` : ""} · {booking.platform}
                    {booking.eta ? ` · ETA ${booking.eta}` : ""}
                  </p>
                </div>
                <StatusBadge status={booking.status} />
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}
