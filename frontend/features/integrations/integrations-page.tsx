"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { TextInput } from "@astryxdesign/core/TextInput";
import { StatusBadge } from "@/components/ui/status-badge";
import { BRAND } from "@/lib/domain/constants";
import { hotel } from "@/lib/domain/engine";
import { ago, formatDay } from "@/lib/domain/format";
import { availableOn, inventoryDrift } from "@/lib/domain/inventory";
import { dstr } from "@/lib/domain/seed";
import { OTAS, PLATFORMS, type Platform } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

export function IntegrationsPage() {
  const data = useHotel();
  const requested = useSearchParams().get("platform");
  const [filter, setFilter] = useState(requested || "All");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [method, setMethod] = useState("widget");

  useEffect(() => {
    if (requested) setFilter(requested);
  }, [requested]);

  if (!data.ready) return <Text color="secondary">Loading accounts…</Text>;

  const today = dstr(Date.now());
  const drift = inventoryDrift(data.channelInventory, data.bookings, data.units, today).slice(0, 12).map((row) => {
    const truth = Math.max(0, availableOn(data.bookings, data.units, row.room_type, row.day));
    return { ...row, id: row.channel + row.room_type + row.day, truth, risk: row.available > truth ? "Overbooking risk" : "Lost sales" };
  });
  const driftColumns: TableColumn<(typeof drift)[number]>[] = [
    { key: "channel", header: "Channel" },
    { key: "room_type", header: "Room type" },
    { key: "day", header: "Date", renderCell: (row) => formatDay(row.day) },
    { key: "available", header: "Channel says" },
    { key: "truth", header: "InnSync says" },
    { key: "risk", header: "Risk" },
  ];
  const jobs = data.syncs.slice(0, 10);
  const activity = data.activity.filter((item) => filter === "All" || item.platform === filter).slice(0, 40);

  return (
    <VStack gap={4}>
      <Heading level={1}>Accounts and integrations</Heading>
      <Text color="secondary">{data.live ? "Data is read from your Supabase project." : "Demo data is held in this browser."} Channel connections are simulated. Real ones need each platform&apos;s approved API access. InnSync never asks for platform passwords.</Text>
      <Grid columns={{ minWidth: 260, max: 3, repeat: "fit" }} gap={4}>
        {PLATFORMS.map((platform) => {
          const bookings = data.bookings.filter((booking) => booking.platform === platform);
          const connected = data.connected[platform];
          const last = data.activity.find((item) => item.platform === platform);
          const ota = (OTAS as readonly string[]).includes(platform);
          return (
            <Card key={platform}>
              <VStack gap={2}>
                <Heading level={3}>{platform}</Heading>
                <Text color="secondary">{!ota ? "Built in" : connected ? "Connected (demo)" : "Not connected"}</Text>
                <Text type="supporting">{BRAND[platform as Platform].features}</Text>
                <Text>Bookings {bookings.length} · confirmed {bookings.filter((booking) => booking.status === "Confirmed").length}</Text>
                <Text type="supporting" color="secondary">Last activity {last ? ago(last.created_at) : "—"}</Text>
                <HStack gap={2} wrap="wrap">
                  <Button label="View activity" size="sm" variant="secondary" onClick={() => setFilter(platform)} />
                  {ota ? (connected ? (
                    <>
                      <Button label="Test" size="sm" variant="secondary" onClick={() => hotel().testChannel(platform)} />
                      <Button label="Disconnect" size="sm" variant="destructive" onClick={() => hotel().setConnected(platform, false)} />
                    </>
                  ) : <Button label="Connect" size="sm" variant="primary" onClick={() => hotel().setConnected(platform, true)} />) : null}
                </HStack>
              </VStack>
            </Card>
          );
        })}
      </Grid>
      <Card>
        <VStack gap={3}>
          <HStack hAlign="between" vAlign="center">
            <Heading level={2}>Inventory sync</Heading>
            <Button label={drift.length ? `Resync ${drift.length}` : "All matched"} variant={drift.length ? "primary" : "secondary"} onClick={() => hotel().resync()} />
          </HStack>
          <Text color="secondary">InnSync&apos;s room list is the truth. After each booking it pushes availability to every other channel.</Text>
          {drift.length ? <Table data={drift} columns={driftColumns} idKey="id" density="compact" /> : <Text weight="semibold">All channels match InnSync.</Text>}
          <Heading level={3}>Recent availability pushes</Heading>
          <Table
            data={jobs}
            columns={[
              { key: "channel", header: "Channel" },
              { key: "room_type", header: "Room type" },
              { key: "dates", header: "Dates", renderCell: (row) => `${formatDay(row.start_date)}–${formatDay(row.end_date)}` },
              { key: "reason", header: "Reason" },
              { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
            ]}
            idKey="id"
            density="compact"
          />
        </VStack>
      </Card>
      <Card>
        <VStack gap={3}>
          <Heading level={2}>Website booking engines</Heading>
          <Text color="secondary">Guests can book on the public page. <Link href="/book">Open the booking page</Link></Text>
          <Table
            data={data.engines}
            columns={[
              { key: "name", header: "Engine" },
              { key: "url", header: "Website" },
              { key: "method", header: "Method" },
              {
                key: "actions",
                header: "Actions",
                renderCell: (row) => (
                  <HStack gap={2}>
                    <Button label="Test booking" size="sm" variant="secondary" onClick={() => void hotel().testEngine(row.id)} />
                    <Button label="Remove" size="sm" variant="destructive" onClick={() => hotel().removeEngine(row.id)} />
                  </HStack>
                ),
              },
            ]}
            idKey="id"
            density="compact"
          />
          <Heading level={3}>Connect an engine</Heading>
          <TextInput label="Name" value={name} onChange={setName} placeholder="Main website" />
          <TextInput label="Website" value={url} onChange={setUrl} placeholder="https://www.yourhotel.com" />
          <Selector label="Method" value={method} options={[{ value: "widget", label: "InnSync booking widget" }, { value: "webhook", label: "Existing engine sends webhooks" }, { value: "api", label: "Existing engine API" }]} onChange={(value) => { if (value) setMethod(value); }} />
          <Button label="Connect" variant="primary" onClick={() => { if (hotel().addEngine(name.trim(), url.trim(), method)) { setName(""); setUrl(""); } }} />
          {data.engineNotice ? <Text type="code">{noticeText(data.engineNotice)}</Text> : null}
        </VStack>
      </Card>
      <VStack gap={3}>
        <Heading level={2}>Account activity</Heading>
        <SegmentedControl label="Activity platform" value={filter} onChange={setFilter} size="sm">
          {["All", ...PLATFORMS].map((item) => <SegmentedControlItem key={item} value={item} label={item} />)}
        </SegmentedControl>
        <List>
          {activity.map((item) => <ListItem key={item.id} label={`${item.platform} · ${item.type}`} description={item.text} endContent={<Text type="supporting" color="secondary">{ago(item.created_at)}</Text>} />)}
        </List>
        {activity.length === 0 ? <Text color="secondary">No activity yet.</Text> : null}
      </VStack>
    </VStack>
  );
}

function noticeText(notice: { name: string; method: string; id: string; secret: string | null; endpoint: string }) {
  if (notice.method === "widget") return `${notice.name} is connected. Embed /booking-widget.js against ${notice.endpoint}, or send guests to /book.`;
  if (notice.method === "webhook") return `${notice.name} is connected. POST signed events to ${notice.endpoint}/inbound-webhook. Engine ${notice.id}. Secret: ${notice.secret}`;
  return `${notice.name} is connected. Polling this engine needs a connector. See docs/inventory-and-channels.md.`;
}
