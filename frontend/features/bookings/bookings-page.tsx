"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { hotel } from "@/lib/domain/engine";
import { formatDay, money } from "@/lib/domain/format";
import { BOOKING_STATUSES, type Booking } from "@/lib/domain/types";
import { REPULL_PLATFORMS } from "@/lib/integrations/catalog";
import { useHotel } from "@/lib/store/use-hotel";

const STATUSES = ["All", ...BOOKING_STATUSES];

export function BookingsPage() {
  const data = useHotel();
  const ref = useSearchParams().get("ref");
  const [status, setStatus] = useState("All");
  const [platform, setPlatform] = useState("All");
  const [selected, setSelected] = useState<string | null>(ref);

  useEffect(() => {
    if (!ref) return;
    setSelected(ref);
    setStatus("All");
    setPlatform("All");
  }, [ref]);

  if (!data.ready) return <p className="text-sm text-muted-foreground">Loading reservations…</p>;

  const rows = data.bookings
    .filter((booking) => (status === "All" || booking.status === status) && (platform === "All" || booking.platform === platform))
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  const current = data.bookings.find((booking) => booking.id === selected) || null;

  return (
    <div className="flex flex-col gap-4">
      <div data-tour-bookings className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Reservations</h1>
        <Button asChild>
          <Link href="/rooms">Walk-in booking</Link>
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <Field className="min-w-[140px]">
          <FieldLabel>Status</FieldLabel>
          <Select value={status} onValueChange={(value) => setStatus(value || "All")}>
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="min-w-[140px]">
          <FieldLabel>Platform</FieldLabel>
          <Select value={platform} onValueChange={(value) => setPlatform(value || "All")}>
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["All", ...REPULL_PLATFORMS].map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {data.bookings.length ? (
        <p className="text-sm text-muted-foreground">
          Showing {rows.length} of {data.bookings.length} reservations. Booking value is not money received.
        </p>
      ) : null}
      {current ? <BookingDetail booking={current} /> : rows.length ? (
        <p className="text-sm text-muted-foreground">Select a reservation to see details and actions.</p>
      ) : null}

      {rows.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ref</TableHead>
              <TableHead>Guest</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Room</TableHead>
              <TableHead>Unit</TableHead>
              <TableHead>Stay</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Button variant="ghost" size="sm" className="h-auto px-2 font-mono text-xs" onClick={() => setSelected(row.id)}>
                    {row.id}
                  </Button>
                </TableCell>
                <TableCell>{row.guest}</TableCell>
                <TableCell>{row.platform}</TableCell>
                <TableCell>{row.room}</TableCell>
                <TableCell>{row.room_unit || "—"}</TableCell>
                <TableCell>
                  {formatDay(row.check_in)} – {formatDay(row.check_out)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <Card className="bg-muted/30">
          <CardContent className="flex flex-col gap-3 pt-5">
            <h2 className="text-lg font-semibold">No reservations yet</h2>
            <p className="text-sm text-muted-foreground">
              Connect a booking account to bring reservations into InnSync, or create a walk-in booking.
            </p>
            <Button asChild className="w-fit">
              <Link href="/integrations">Connect an account</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function BookingDetail({ booking }: { booking: Booking }) {
  const next = ["Confirmed", "Checked In", "Checked Out", "Cancelled"].filter((status) => status !== booking.status);
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 pt-5">
        <h2 className="text-lg font-semibold">{booking.id}</h2>
        <p>{booking.guest}</p>
        <Fact label="Source" value={booking.platform} />
        <Fact label="Room" value={`${booking.room} · ${booking.room_unit || "—"}`} />
        <Fact label="Stay" value={`${formatDay(booking.check_in)} – ${formatDay(booking.check_out)}`} />
        <Fact label="Guests" value={String(booking.guests)} />
        <Fact label="Gross booking value" value={money(booking.amount)} />
        <Fact label="Payment" value={booking.payment} />
        <div className="flex flex-wrap gap-2 pt-1">
          {next.map((status) => (
            <Button
              key={status}
              variant={status === "Cancelled" ? "destructive" : "secondary"}
              size="sm"
              onClick={() => hotel().changeStatus(booking.id, status)}
            >
              {status === "Confirmed" ? "Confirm" : status === "Cancelled" ? "Cancel" : status}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}
