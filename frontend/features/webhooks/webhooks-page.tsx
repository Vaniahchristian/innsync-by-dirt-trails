"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Switch } from "@astryxdesign/core/Switch";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { TextInput } from "@astryxdesign/core/TextInput";
import { StatusBadge } from "@/components/ui/status-badge";
import { hotel } from "@/lib/domain/engine";
import { OUTBOUND_EVENTS, type Endpoint, type OutboxItem } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

export function WebhooksPage() {
  const data = useHotel();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([...OUTBOUND_EVENTS]);
  const [selected, setSelected] = useState<string | null>(null);
  if (!data.ready) return <Text color="secondary">Loading webhooks…</Text>;

  const deliveries = data.outbox.slice(0, 25);
  const current = data.outbox.find((item) => item.id === selected) || null;
  const endpointColumns: TableColumn<Endpoint>[] = [
    { key: "name", header: "System" },
    { key: "url", header: "URL" },
    { key: "events", header: "Events", renderCell: (row) => `${row.events.length} of ${OUTBOUND_EVENTS.length}` },
    { key: "active", header: "State", renderCell: (row) => <StatusBadge status={row.active ? "done" : "pending"} /> },
    {
      key: "actions",
      header: "Actions",
      renderCell: (row) => (
        <HStack gap={2} wrap="wrap">
          <Button label="Send test" size="sm" variant="secondary" onClick={() => hotel().sendTest(row.id)} />
          <Button label={row.active ? "Pause" : "Resume"} size="sm" variant="secondary" onClick={() => hotel().toggleEndpoint(row.id)} />
          <Button label="Remove" size="sm" variant="destructive" onClick={() => hotel().removeEndpoint(row.id)} />
        </HStack>
      ),
    },
  ];
  const deliveryColumns: TableColumn<OutboxItem>[] = [
    { key: "event_type", header: "Event", renderCell: (row) => <Button label={row.event_type} size="sm" variant="ghost" onClick={() => setSelected(row.id)} /> },
    { key: "endpoint_id", header: "System", renderCell: (row) => data.endpoints.find((endpoint) => endpoint.id === row.endpoint_id)?.name || "—" },
    { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
    { key: "attempts", header: "Tries" },
  ];

  return (
    <VStack gap={4}>
      <Heading level={1}>API and webhooks</Heading>
      <Text color="secondary">{data.live ? "Changes are fanned out by database triggers and delivered by the dispatch-outbox function." : "Demo deliveries are simulated and nothing leaves this browser."}</Text>
      <Card>
        <VStack gap={3}>
          <Heading level={2}>Connected systems</Heading>
          <Table data={data.endpoints} columns={endpointColumns} idKey="id" density="compact" />
          <Heading level={3}>Add a system</Heading>
          <TextInput label="Name" value={name} onChange={setName} placeholder="Hotel PMS" />
          <TextInput label="URL" value={url} onChange={setUrl} placeholder="https://example.com/webhook" />
          <VStack gap={2}>
            {OUTBOUND_EVENTS.map((eventName) => (
              <Switch key={eventName} label={eventName} value={events.includes(eventName)} onChange={(checked) => setEvents((currentEvents) => checked ? [...currentEvents, eventName] : currentEvents.filter((item) => item !== eventName))} />
            ))}
          </VStack>
          <Button label="Create endpoint" variant="primary" onClick={() => { hotel().addEndpoint(name.trim(), url.trim(), events); setName(""); setUrl(""); }} />
          {data.endpointSecret ? <Text type="code">Signing secret, shown once: {data.endpointSecret}</Text> : null}
        </VStack>
      </Card>
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Delivery log</Heading>
            <Table data={deliveries} columns={deliveryColumns} idKey="id" density="compact" hasHover />
            {deliveries.length === 0 ? <Text color="secondary">No deliveries yet. Confirm a booking or change room availability.</Text> : null}
            {current ? <Text type="code">{JSON.stringify(current.payload, null, 2)}</Text> : <Text color="secondary">Select a delivery to see the payload.</Text>}
          </VStack>
        </Card>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Inbound events</Heading>
            <Text color="secondary">Other systems change InnSync by sending signed events.</Text>
            <HStack gap={2} wrap="wrap">
              <Button label="PMS: guest checked in" variant="secondary" onClick={() => hotel().simulateCheckIn()} />
              <Button label="Rasaven: new booking" variant="secondary" onClick={() => void hotel().simulateRasaven()} />
            </HStack>
            <Text type="code">POST /functions/v1/inbound-webhook with type booking.upsert. Event ids are idempotent.</Text>
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}
