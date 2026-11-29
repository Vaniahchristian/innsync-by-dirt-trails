"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { monthName } from "@/lib/domain/format";
import { dstr } from "@/lib/domain/seed";
import { useHotel } from "@/lib/store/use-hotel";

export function CalendarPage() {
  const data = useHotel();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const [day, setDay] = useState(now.getDate());
  if (!data.ready) return <p className="text-sm text-muted-foreground">Loading the calendar…</p>;

  const count = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const active = data.bookings.filter((booking) => booking.status !== "Cancelled");
  const iso = dstr(new Date(year, month, day).getTime());
  const arrivals = active.filter((booking) => booking.check_in === iso);
  const departures = active.filter((booking) => booking.check_out === iso);
  const staying = active.filter((booking) => booking.check_in <= iso && booking.check_out > iso);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">
        Calendar · {monthName(new Date(year, month, 1))}
      </h1>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Card>
          <CardContent className="pt-5">
            <div className="grid grid-cols-7 gap-1">
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((label) => (
                <span key={label} className="text-center text-xs text-muted-foreground">
                  {label}
                </span>
              ))}
              {Array.from({ length: offset }, (_, index) => (
                <span key={"pad" + index} />
              ))}
              {Array.from({ length: count }, (_, index) => {
                const date = index + 1;
                const key = dstr(new Date(year, month, date).getTime());
                const ins = active.filter((booking) => booking.check_in === key).length;
                return (
                  <Button
                    key={date}
                    type="button"
                    size="sm"
                    variant={date === day ? "default" : "ghost"}
                    className="h-9 w-full px-1 text-xs"
                    onClick={() => setDay(date)}
                  >
                    {ins ? `${date} · ${ins}` : String(date)}
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              {day} {now.toLocaleString("en-GB", { month: "long" })}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <DayStat label="Arrivals" value={arrivals.length} />
            <DayStat label="Departures" value={departures.length} />
            <DayStat label="Stays in progress" value={staying.length} />
            <h3 className="pt-2 text-base font-semibold">Arrivals</h3>
            <div className="divide-y rounded-lg border">
              {arrivals.map((booking) => (
                <Link
                  key={booking.id}
                  href={`/bookings?ref=${booking.id}`}
                  className="block px-4 py-3 text-sm hover:bg-muted/50"
                >
                  <p className="font-medium">{booking.guest}</p>
                  <p className="text-xs text-muted-foreground">
                    {booking.eta || "—"} · {booking.platform} · {booking.room}
                  </p>
                </Link>
              ))}
            </div>
            {arrivals.length === 0 ? <p className="text-sm text-muted-foreground">No arrivals.</p> : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function DayStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}