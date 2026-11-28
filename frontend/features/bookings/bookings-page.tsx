"use client";

import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Table, proportional } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { StatusBadge } from "@/components/ui/status-badge";
import { hotel } from "@/lib/domain/engine";
import { formatDay, money } from "@/lib/domain/format";
import { BOOKING_STATUSES, PLATFORMS, type Booking } from "@/lib/domain/types";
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

  if (!data.ready) return <Text color="secondary">Loading reservations…</Text>;

  const rows = data.bookings
    .filter((booking) => (status === "All" || booking.status === status) && (platform === "All" || booking.platform === platform))
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  const current = data.bookings.find((booking) => booking.id === selected) || null;
  const columns: TableColumn<Booking>[] = [
    { key: "id", header: "Ref", width: proportional(1.2, { minWidth: 128 }), renderCell: (row) => <Button label={row.id} variant="ghost" size="sm" onClick={() => setSelected(row.id)} /> },
    { key: "guest", header: "Guest", width: proportional(1.4, { minWidth: 150 }) },
    { key: "platform", header: "Source", width: proportional(1, { minWidth: 110 }) },
    { key: "room", header: "Room", width: proportional(1.4, { minWidth: 160 }) },
    { key: "room_unit", header: "Unit", width: proportional(0.8, { minWidth: 88 }), renderCell: (row) => row.room_unit || "—" },
    { key: "stay", header: "Stay", width: proportional(1.3, { minWidth: 148 }), renderCell: (row) => `${formatDay(row.check_in)} – ${formatDay(row.check_out)}` },
    { key: "status", header: "Status", width: proportional(1.1, { minWidth: 124 }), renderCell: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Reservations</Heading>
        <Button label="Walk-in booking" variant="primary" href="/rooms" as={NextLink} />
      </HStack>
      <HStack gap={3} vAlign="end" wrap="wrap">
        <SegmentedControl label="Status" value={status} onChange={setStatus} size="sm">
          {STATUSES.map((item) => <SegmentedControlItem key={item} value={item} label={item} />)}
        </SegmentedControl>
        <Selector label="Platform" size="sm" value={platform} options={["All", ...PLATFORMS]} onChange={(value) => setPlatform(value || "All")} />
      </HStack>
      <Text color="secondary">Showing {rows.length} of {data.bookings.length} reservations. Booking value is not money received.</Text>
      {current ? <BookingDetail booking={current} /> : <Text color="secondary">Select a reservation to see details and actions.</Text>}
      <Table data={rows} columns={columns} idKey="id" hasHover />
    </VStack>
  );
}

function BookingDetail({ booking }: { booking: Booking }) {
  const next = ["Confirmed", "Checked In", "Checked Out", "Cancelled"].filter((status) => status !== booking.status);
  return (
    <Card width={480}>
      <VStack gap={2}>
        <Heading level={2}>{booking.id}</Heading>
        <Text>{booking.guest}</Text>
        <Fact label="Source" value={booking.platform} />
        <Fact label="Room" value={`${booking.room} · ${booking.room_unit || "—"}`} />
        <Fact label="Stay" value={`${formatDay(booking.check_in)} – ${formatDay(booking.check_out)}`} />
        <Fact label="Guests" value={String(booking.guests)} />
        <Fact label="Gross booking value" value={money(booking.amount)} />
        <Fact label="Payment" value={booking.payment} />
        <HStack gap={2} wrap="wrap">
          {next.map((status) => (
            <Button key={status} label={status === "Confirmed" ? "Confirm" : status === "Cancelled" ? "Cancel" : status} variant={status === "Cancelled" ? "destructive" : "secondary"} onClick={() => hotel().changeStatus(booking.id, status)} />
          ))}
        </HStack>
      </VStack>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <HStack hAlign="between">
      <Text color="secondary">{label}</Text>
      <Text weight="semibold">{value}</Text>
    </HStack>
  );
}
