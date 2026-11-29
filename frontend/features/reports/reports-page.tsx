"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { money } from "@/lib/domain/format";
import { sourceReport } from "@/lib/domain/reports";
import { useHotel } from "@/lib/store/use-hotel";

export function ReportsPage() {
  const data = useHotel();
  const [days, setDays] = useState("7");
  if (!data.ready) return <p className="text-muted-foreground">Loading reports…</p>;
  const since = Date.now() - Number(days) * 86400000;
  const sources = [...new Set(data.bookings.filter((booking) => +new Date(booking.created_at) >= since).map((booking) => booking.platform))].sort();
  const report = sourceReport(data.bookings, sources, Number(days));
  const peak = Math.max(1, ...Object.values(report.byPlatform));
  const urgent = data.messages.filter((message) => message.kind === "u" && message.status === "open").length;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
      <Field className="max-w-xs">
        <FieldLabel>Range</FieldLabel>
        <Select value={days} onValueChange={(value) => setDays(value || "7")}>
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Reservations by source</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {sources.map((name) => {
              const count = report.byPlatform[name] || 0;
              return (
                <div key={name} className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>{name}</span>
                    <span className="font-medium tabular-nums">{count}</span>
                  </div>
                  <Progress value={(count / peak) * 100} />
                </div>
              );
            })}
            {!sources.length ? <p className="text-sm text-muted-foreground">No reservation sources yet.</p> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Key metrics</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Fact label="Reservations received" value={String(report.rows.length)} />
            <Fact label="Cancellation rate" value={`${report.rows.length ? Math.round((report.cancelled / report.rows.length) * 100) : 0}%`} />
            <Fact label="Gross booking value" value={money(report.gross)} />
            <Fact label="Marked as paid" value={money(report.paid)} />
            <Fact label="Not yet paid" value={money(report.gross - report.paid)} />
            <Fact label="Open urgent messages" value={String(urgent)} />
            <p className="text-xs text-muted-foreground">Booking value is not revenue received. Actual revenue needs real payment and payout data.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
