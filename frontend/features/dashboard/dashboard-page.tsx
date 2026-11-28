"use client";

import NextLink from "next/link";
import { useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Divider } from "@astryxdesign/core/Divider";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { StatusBadge } from "@/components/ui/status-badge";
import { ago, greeting, money, sumAmounts } from "@/lib/domain/format";
import { availableOn, occupancy } from "@/lib/domain/inventory";
import { dstr, ROOMS } from "@/lib/domain/seed";
import { PLATFORMS } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

const FILTERS = ["All Platforms", ...PLATFORMS];

export function DashboardPage() {
  const hotel = useHotel();
  const [platform, setPlatform] = useState("All Platforms");
  const [inbox, setInbox] = useState("u");
  const [arrivals, setArrivals] = useState("upcoming");
  if (!hotel.ready) return <Text color="secondary">Loading the dashboard…</Text>;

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
  const rooms = occupancy(hotel.bookings, hotel.units, today, ROOMS.map((room) => room[0]));
  const week = hotel.bookings.filter((booking) => +new Date(booking.created_at) >= Date.now() - 7 * 86400000 && booking.status !== "Cancelled");
  const nights = week.reduce((sum, booking) => sum + Math.max(1, Math.round((+new Date(booking.check_out) - +new Date(booking.check_in)) / 86400000)), 0);
  const upcoming = hotel.bookings.filter((booking) => booking.status === "Confirmed" && booking.check_in === today && matches(booking.platform));
  const staying = hotel.bookings.filter((booking) => booking.status === "Checked In" && booking.check_in <= today && booking.check_out > today && matches(booking.platform));
  const shown = (arrivals === "upcoming" ? upcoming : staying).slice(0, 8);
  const hello = greeting(new Date());
  const inboxRows = open.filter((message) => inbox === "a" || message.kind === inbox).slice(0, 6);
  const platformRows = PLATFORMS.filter(matches).map((name) => {
    const rows = hotel.bookings.filter((booking) => booking.platform === name);
    return {
      id: name,
      platform: name,
      inquiries: open.filter((message) => message.platform === name).length,
      pending: rows.filter((booking) => booking.status === "Pending").length,
      today: rows.filter((booking) => +new Date(booking.created_at) >= start.getTime()).length,
    };
  });

  const columns: TableColumn<(typeof platformRows)[number]>[] = [
    { key: "platform", header: "Platform", renderCell: (row) => <Link as={NextLink} href={`/integrations?platform=${encodeURIComponent(row.platform)}`}>{row.platform}</Link> },
    { key: "inquiries", header: "Open inquiries" },
    { key: "pending", header: "Pending" },
    { key: "today", header: "Created today" },
  ];
  const stayColumns: TableColumn<(typeof shown)[number]>[] = [
    { key: "eta", header: "Time", renderCell: (row) => row.eta || "—" },
    { key: "guest", header: "Guest", renderCell: (row) => <Link as={NextLink} href={`/bookings?ref=${row.id}`}>{row.guest}</Link> },
    { key: "platform", header: "Source" },
    { key: "room", header: "Room" },
    { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <VStack gap={6}>
      <VStack gap={1}>
        <Heading level={1}>{hello.text}</Heading>
        <Text color="secondary">All your booking platforms, messages and reservations in one place.</Text>
      </VStack>
      <SegmentedControl label="Booking platform" value={platform} onChange={setPlatform} size="sm">
        {FILTERS.map((name) => <SegmentedControlItem key={name} value={name} label={name} />)}
      </SegmentedControl>
      <Grid columns={{ minWidth: 220, max: 4, repeat: "fit" }} gap={4}>
        <Metric label="Bookings today" value={String(createdToday.length)} note={`${createdToday.length >= createdYesterday ? "Up" : "Down"} ${Math.abs(createdToday.length - createdYesterday)} vs. yesterday`} />
        <Metric label="Open messages" value={String(open.length)} note={`${open.filter((message) => message.kind === "u").length} urgent`} />
        <Metric label="Rooms occupied" value={`${rooms.occupied} / ${rooms.total}`} note="Tonight" />
        <Metric label="Booking value, 7 days" value={money(sumAmounts(week))} note={week.length ? `${(nights / week.length).toFixed(1)} night average stay` : "No stays"} />
      </Grid>
      <Grid columns={{ minWidth: 280, max: 2, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={3}>
            <Heading level={3}>Rooms occupied</Heading>
            <ProgressBar label="Rooms occupied" value={rooms.occupied} max={Math.max(rooms.total, 1)} hasValueLabel />
            <Heading level={3}>Available rooms</Heading>
            <ProgressBar label="Available rooms" value={rooms.free} max={Math.max(rooms.total, 1)} variant="success" hasValueLabel />
          </VStack>
        </Card>
        <Card>
          <VStack gap={2}>
            <Heading level={3}>Free tonight</Heading>
            <List>
              {ROOMS.map(([name]) => {
                const free = Math.max(0, availableOn(hotel.bookings, hotel.units, name, today));
                return <ListItem key={name} label={name} description={`${free} available`} href="/rooms" endContent={<Text color={free ? "secondary" : "primary"}>{free}</Text>} />;
              })}
            </List>
          </VStack>
        </Card>
      </Grid>
      <Divider />
      <HStack hAlign="between" vAlign="center">
        <Heading level={2}>Booking platforms</Heading>
        <Link as={NextLink} href="/integrations">Manage accounts</Link>
      </HStack>
      <Table data={platformRows} columns={columns} idKey="id" density="compact" hasHover />
      <Divider />
      <HStack hAlign="between" vAlign="center">
        <Heading level={2}>Inbox</Heading>
        <Link as={NextLink} href="/messages">View all messages</Link>
      </HStack>
      <SegmentedControl label="Inbox" value={inbox} onChange={setInbox} size="sm">
        <SegmentedControlItem value="u" label={`Urgent (${open.filter((message) => message.kind === "u").length})`} />
        <SegmentedControlItem value="c" label={`Consultations (${open.filter((message) => message.kind === "c").length})`} />
        <SegmentedControlItem value="a" label={`All (${open.length})`} />
      </SegmentedControl>
      <List>
        {inboxRows.map((message) => (
          <ListItem key={message.id} label={message.subject} description={`${message.platform} · ${message.body}`} href="/messages" endContent={<Text type="supporting" color="secondary">{ago(message.received_at)}</Text>} />
        ))}
      </List>
      {inboxRows.length === 0 ? <Text color="secondary">No messages for this view.</Text> : null}
      <Divider />
      <HStack hAlign="between" vAlign="center">
        <Heading level={2}>Today</Heading>
        <Link as={NextLink} href="/bookings">View all reservations</Link>
      </HStack>
      <SegmentedControl label="Today's bookings" value={arrivals} onChange={setArrivals} size="sm">
        <SegmentedControlItem value="upcoming" label="Upcoming" />
        <SegmentedControlItem value="in" label="Checked in" />
      </SegmentedControl>
      <Table data={shown} columns={stayColumns} idKey="id" density="compact" hasHover />
      {shown.length === 0 ? <Text color="secondary">No bookings for this platform today.</Text> : null}
    </VStack>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <Card>
      <VStack gap={1}>
        <Heading level={4}>{label}</Heading>
        <Heading level={2}>{value}</Heading>
        <Text type="supporting" color="secondary">{note}</Text>
      </VStack>
    </Card>
  );
}
