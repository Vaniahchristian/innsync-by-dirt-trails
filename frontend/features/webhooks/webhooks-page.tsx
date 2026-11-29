"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hotel } from "@/lib/domain/engine";
import { OUTBOUND_EVENTS, type Endpoint, type OutboxItem } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

type Column<T> = {
  key: string;
  header: string;
  renderCell?: (row: T) => React.ReactNode;
};

export function WebhooksPage() {
  const data = useHotel();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([...OUTBOUND_EVENTS]);
  const [selected, setSelected] = useState<string | null>(null);
  if (!data.ready) return <p className="text-muted-foreground">Loading webhooks…</p>;

  const deliveries = data.outbox.slice(0, 25);
  const current = data.outbox.find((item) => item.id === selected) || null;
  const endpointColumns: Column<Endpoint>[] = [
    { key: "name", header: "System" },
    { key: "url", header: "URL" },
    { key: "events", header: "Events", renderCell: (row) => `${row.events.length} of ${OUTBOUND_EVENTS.length}` },
    { key: "active", header: "State", renderCell: (row) => <StatusBadge status={row.active ? "done" : "pending"} /> },
    {
      key: "actions",
      header: "Actions",
      renderCell: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => hotel().sendTest(row.id)}>
            Send test
          </Button>
          <Button size="sm" variant="secondary" onClick={() => hotel().toggleEndpoint(row.id)}>
            {row.active ? "Pause" : "Resume"}
          </Button>
          <Button size="sm" variant="destructive" onClick={() => hotel().removeEndpoint(row.id)}>
            Remove
          </Button>
        </div>
      ),
    },
  ];
  const deliveryColumns: Column<OutboxItem>[] = [
    {
      key: "event_type",
      header: "Event",
      renderCell: (row) => (
        <Button size="sm" variant="ghost" className="h-auto px-2 py-1 font-normal" onClick={() => setSelected(row.id)}>
          {row.event_type}
        </Button>
      ),
    },
    {
      key: "endpoint_id",
      header: "System",
      renderCell: (row) => data.endpoints.find((endpoint) => endpoint.id === row.endpoint_id)?.name || "—",
    },
    { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
    { key: "attempts", header: "Tries" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">API and webhooks</h1>
        <p className="mt-1 text-muted-foreground">
          {data.live
            ? "Changes are fanned out by database triggers and delivered by the dispatch-outbox function."
            : "Demo deliveries are simulated and nothing leaves this browser."}
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Connected systems</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <DataTable data={data.endpoints} columns={endpointColumns} idKey="id" />
          <h3 className="text-base font-semibold">Add a system</h3>
          <Field>
            <FieldLabel htmlFor="endpoint-name">Name</FieldLabel>
            <Input id="endpoint-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Hotel PMS" />
          </Field>
          <Field>
            <FieldLabel htmlFor="endpoint-url">URL</FieldLabel>
            <Input id="endpoint-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/webhook" />
          </Field>
          <div className="flex flex-col gap-3">
            {OUTBOUND_EVENTS.map((eventName) => (
              <div key={eventName} className="flex items-center justify-between gap-4">
                <label htmlFor={`event-${eventName}`} className="text-sm">
                  {eventName}
                </label>
                <Switch
                  id={`event-${eventName}`}
                  checked={events.includes(eventName)}
                  onCheckedChange={(checked) =>
                    setEvents((currentEvents) =>
                      checked ? [...currentEvents, eventName] : currentEvents.filter((item) => item !== eventName),
                    )
                  }
                />
              </div>
            ))}
          </div>
          <Button
            onClick={() => {
              hotel().addEndpoint(name.trim(), url.trim(), events);
              setName("");
              setUrl("");
            }}
          >
            Create endpoint
          </Button>
          {data.endpointSecret ? (
            <p className="font-mono text-xs">Signing secret, shown once: {data.endpointSecret}</p>
          ) : null}
        </CardContent>
      </Card>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Delivery log</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <DataTable data={deliveries} columns={deliveryColumns} idKey="id" hover />
            {deliveries.length === 0 ? (
              <p className="text-muted-foreground">No deliveries yet. Confirm a booking or change room availability.</p>
            ) : null}
            {current ? (
              <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{JSON.stringify(current.payload, null, 2)}</pre>
            ) : (
              <p className="text-muted-foreground">Select a delivery to see the payload.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Inbound events</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-muted-foreground">Other systems change InnSync by sending signed events.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => hotel().simulateCheckIn()}>
                PMS: guest checked in
              </Button>
              <Button variant="secondary" onClick={() => void hotel().simulateRasaven()}>
                Rasaven: new booking
              </Button>
            </div>
            <p className="font-mono text-xs">POST /functions/v1/inbound-webhook with type booking.upsert. Event ids are idempotent.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  idKey,
  hover,
}: {
  data: T[];
  columns: Column<T>[];
  idKey: keyof T;
  hover?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead key={col.key}>{col.header}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row) => (
            <TableRow key={String(row[idKey])} className={hover ? "hover:bg-muted/50" : undefined}>
              {columns.map((col) => (
                <TableCell key={col.key} className="text-sm">
                  {col.renderCell ? col.renderCell(row) : String(row[col.key as keyof T] ?? "")}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}