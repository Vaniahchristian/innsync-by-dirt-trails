"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmailBriefing } from "@/components/email-briefing";
import { cn } from "@/lib/utils";
import { ago, greeting, money, sumAmounts } from "@/lib/domain/format";
import { availableOn, occupancy } from "@/lib/domain/inventory";
import { dstr } from "@/lib/domain/seed";
import { REPULL_PLATFORMS } from "@/lib/integrations/catalog";
import { useHotel } from "@/lib/store/use-hotel";

const FILTERS = ["All Platforms", ...REPULL_PLATFORMS];

export function DashboardPage() {
  const hotel = useHotel();
  const [platform, setPlatform] = useState("All Platforms");
  const [inbox, setInbox] = useState("u");
  const [arrivals, setArrivals] = useState("upcoming");
  if (!hotel.ready) return <p className="text-sm text-muted-foreground">Loading the dashboard…</p>;

  const matches = (name: string) => platform === "All Platforms" || name === platform;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = dstr(start.getTime());
  const createdToday = hotel.bookings.filter((booking) => +new Date(booking.created_at) >= start.getTime());
  const createdYesterday = hotel.bookings.filter((booking) => {
    const time = +new Date(booking.created_at);
    return time >= start.getTime() - 86400000 && time < start.getTime();
  }).length;
  const open = hotel.messages.filter((message) => message.status === "open" && matches(message.platform));
  const roomNames = [...new Set(hotel.units.map((unit) => unit.type))];
  const rooms = occupancy(hotel.bookings, hotel.units, today, roomNames);
  const week = hotel.bookings.filter((booking) => +new Date(booking.created_at) >= Date.now() - 7 * 86400000 && booking.status !== "Cancelled");
  const nights = week.reduce((sum, booking) => sum + Math.max(1, Math.round((+new Date(booking.check_out) - +new Date(booking.check_in)) / 86400000)), 0);
  const upcoming = hotel.bookings.filter((booking) => booking.status === "Confirmed" && booking.check_in === today && matches(booking.platform));
  const staying = hotel.bookings.filter((booking) => booking.status === "Checked In" && booking.check_in <= today && booking.check_out > today && matches(booking.platform));
  const shown = (arrivals === "upcoming" ? upcoming : staying).slice(0, 8);
  const hello = greeting(new Date());
  const inboxRows = open.filter((message) => inbox === "a" || message.kind === inbox).slice(0, 6);
  const platformRows = REPULL_PLATFORMS.filter(matches).map((name) => {
    const rows = hotel.bookings.filter((booking) => booking.platform === name);
    return {
      id: name,
      platform: name,
      inquiries: open.filter((message) => message.platform === name).length,
      pending: rows.filter((booking) => booking.status === "Pending").length,
      today: rows.filter((booking) => +new Date(booking.created_at) >= start.getTime()).length,
    };
  });

  const occupiedPct = (rooms.occupied / Math.max(rooms.total, 1)) * 100;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Operations overview</h1>
          <p className="text-sm text-muted-foreground">
            {hello.text}. Reservations, messages and room availability across your accounts.
          </p>
        </div>
        <Button variant="link" asChild className="h-auto px-0">
          <Link href="/integrations">Manage connected accounts</Link>
        </Button>
      </div>

      <Field className="max-w-xs">
        <FieldLabel>View platform</FieldLabel>
        <Select value={platform} onValueChange={(value) => setPlatform(value || "All Platforms")}>
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <div data-tour-dashboard className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Metric
          label="Bookings today"
          value={String(createdToday.length)}
          note={`${createdToday.length >= createdYesterday ? "Up" : "Down"} ${Math.abs(createdToday.length - createdYesterday)} vs. yesterday`}
        />
        <Metric label="Open messages" value={String(open.length)} note={`${open.filter((message) => message.kind === "u").length} urgent`} />
        <Metric label="Rooms occupied" value={`${rooms.occupied} / ${rooms.total}`} note="Tonight" />
        <Metric
          label="Booking value, 7 days"
          value={money(sumAmounts(week))}
          note={week.length ? `${(nights / week.length).toFixed(1)} night average stay` : "No stays"}
        />
      </div>

      <EmailBriefing />

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
        <Card>
          <CardHeader>
            <CardTitle>Room availability</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {rooms.total ? `${rooms.free} of ${rooms.total} rooms available tonight` : "No rooms configured yet"}
            </p>
            <div className="flex flex-col gap-2">
              <div className="flex justify-between text-sm">
                <span>Occupied tonight</span>
                <span className="font-medium">
                  {rooms.occupied} / {rooms.total}
                </span>
              </div>
              <Progress value={occupiedPct} />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Free tonight</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y rounded-lg border">
              {roomNames.map((name) => {
                const free = Math.max(0, availableOn(hotel.bookings, hotel.units, name, today));
                return (
                  <Link
                    key={name}
                    href="/rooms"
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/50"
                  >
                    <div>
                      <p className="font-medium">{name}</p>
                      <p className="text-xs text-muted-foreground">{free} available</p>
                    </div>
                    <span className={cn("tabular-nums", free ? "text-muted-foreground" : "font-semibold")}>{free}</span>
                  </Link>
                );
              })}
              {!roomNames.length ? <p className="px-4 py-3 text-sm text-muted-foreground">No rooms configured yet.</p> : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Across your platforms</h2>
        <Button variant="link" asChild className="h-auto px-0">
          <Link href="/integrations">View connections</Link>
        </Button>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Platform</TableHead>
            <TableHead>Open inquiries</TableHead>
            <TableHead>Pending</TableHead>
            <TableHead>Created today</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {platformRows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <Link
                  href={`/integrations?platform=${encodeURIComponent(row.platform)}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {row.platform}
                </Link>
              </TableCell>
              <TableCell>{row.inquiries}</TableCell>
              <TableCell>{row.pending}</TableCell>
              <TableCell>{row.today}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Inbox</h2>
        <Button variant="link" asChild className="h-auto px-0">
          <Link href="/messages">View all messages</Link>
        </Button>
      </div>
      <Field className="max-w-xs">
        <FieldLabel>Inbox</FieldLabel>
        <Select value={inbox} onValueChange={(value) => setInbox(value || "u")}>
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="u">Urgent ({open.filter((message) => message.kind === "u").length})</SelectItem>
            <SelectItem value="c">Consultations ({open.filter((message) => message.kind === "c").length})</SelectItem>
            <SelectItem value="a">All ({open.length})</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <div className="divide-y rounded-xl border bg-card">
        {inboxRows.map((message) => (
          <Link key={message.id} href="/messages" className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-muted/50">
            <div className="min-w-0">
              <p className="truncate font-medium text-sm">{message.subject}</p>
              <p className="text-xs text-muted-foreground">
                {message.platform} · {message.body}
              </p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">{ago(message.received_at)}</span>
          </Link>
        ))}
      </div>
      {inboxRows.length === 0 ? <p className="text-sm text-muted-foreground">No messages for this view.</p> : null}

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight">Today</h2>
        <Button variant="link" asChild className="h-auto px-0">
          <Link href="/bookings">View all reservations</Link>
        </Button>
      </div>
      <Field className="max-w-xs">
        <FieldLabel>Today&apos;s bookings</FieldLabel>
        <Select value={arrivals} onValueChange={(value) => setArrivals(value || "upcoming")}>
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="upcoming">Upcoming</SelectItem>
            <SelectItem value="in">Checked in</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Time</TableHead>
            <TableHead>Guest</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Room</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <TableRow key={row.id}>
              <TableCell>{row.eta || "—"}</TableCell>
              <TableCell>
                <Link href={`/bookings?ref=${row.id}`} className="text-primary underline-offset-4 hover:underline">
                  {row.guest}
                </Link>
              </TableCell>
              <TableCell>{row.platform}</TableCell>
              <TableCell>{row.room}</TableCell>
              <TableCell>
                <StatusBadge status={row.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {shown.length === 0 ? <p className="text-sm text-muted-foreground">No bookings for this platform today.</p> : null}
    </div>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1 pt-5">
        <h4 className="text-sm font-medium text-muted-foreground">{label}</h4>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}
