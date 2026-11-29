"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hotel } from "@/lib/domain/engine";
import { ago, formatDay } from "@/lib/domain/format";
import { availableOn, inventoryDrift } from "@/lib/domain/inventory";
import { dstr } from "@/lib/domain/seed";
import type { IntegrationEventRecord } from "@/lib/domain/types";
import { INTEGRATIONS, pathLabel, statusLabel, type IntegrationStatus } from "@/lib/integrations/catalog";
import { useHotel } from "@/lib/store/use-hotel";

type Column<T> = {
  key: string;
  header: string;
  renderCell?: (row: T) => React.ReactNode;
};

export function IntegrationsPage() {
  const data = useHotel();
  const requested = useSearchParams().get("platform");
  const [filter, setFilter] = useState(requested || "All");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [method, setMethod] = useState("widget");
  const [emailAccounts, setEmailAccounts] = useState<Array<{ id: string; username: string; host: string; folder: string; authType?: string }>>([]);
  const [emailAlerts, setEmailAlerts] = useState<Array<{ id: string; accountId: string; page: number; category: string; summary: string; priority: string }>>([]);
  const [emailReady, setEmailReady] = useState(false);
  const emailCount = emailReady ? emailAccounts.length : null;

  useEffect(() => {
    if (requested) setFilter(requested);
  }, [requested]);

  useEffect(() => {
    void hotel().refreshIntegrations();
    void Promise.all([
      fetch("/api/email/accounts").then(async (response) => {
        if (!response.ok) return [];
        const result = await response.json();
        return Array.isArray(result.accounts) ? result.accounts : [];
      }),
      fetch("/api/email/triage", { cache: "no-store" }).then(async (response) => {
        if (!response.ok) return [];
        const result = await response.json();
        return Array.isArray(result.highlights) ? result.highlights : [];
      }),
    ])
      .then(([accounts, highlights]) => {
        setEmailAccounts(accounts);
        setEmailAlerts(
          highlights.filter((item: { category?: string }) =>
            ["booking", "inquiry", "cancellation", "urgent"].includes(String(item.category || "")),
          ),
        );
        setEmailReady(true);
      })
      .catch(() => {
        setEmailAccounts([]);
        setEmailAlerts([]);
        setEmailReady(true);
      });
  }, []);

  if (!data.ready) return <p className="text-muted-foreground">Loading accounts…</p>;

  const today = dstr(Date.now());
  const drift = inventoryDrift(data.channelInventory, data.bookings, data.units, today)
    .slice(0, 12)
    .map((row) => {
      const truth = Math.max(0, availableOn(data.bookings, data.units, row.room_type, row.day));
      return { ...row, id: row.channel + row.room_type + row.day, truth, risk: row.available > truth ? "Overbooking risk" : "Lost sales" };
    });
  const driftColumns: Column<(typeof drift)[number]>[] = [
    { key: "channel", header: "Channel" },
    { key: "room_type", header: "Room type" },
    { key: "day", header: "Date", renderCell: (row) => formatDay(row.day) },
    { key: "available", header: "Channel says" },
    { key: "truth", header: "InnSync says" },
    { key: "risk", header: "Risk" },
  ];
  const jobs = data.syncs.slice(0, 10);
  const emailFilter = filter === "Email inboxes";
  const hotelActivity = data.activity
    .filter((item) => filter === "All" || (!emailFilter && item.platform === filter))
    .slice(0, 40)
    .map((item) => ({
      id: String(item.id),
      title: `${item.platform} · ${item.type}`,
      text: item.text,
      when: item.created_at,
      href: null as string | null,
    }));
  const mailboxActivity = emailAccounts.map((account) => ({
    id: `mailbox-${account.id}`,
    title: `Email inboxes · connected`,
    text: `${account.username} on ${account.authType === "google_oauth" ? "Google" : account.host} · ${account.folder}`,
    when: "",
    href: `/email?account=${encodeURIComponent(account.id)}`,
  }));
  const alertActivity = emailAlerts.slice(0, 20).map((item) => ({
    id: `alert-${item.accountId}-${item.id}`,
    title: `Email inboxes · ${item.category}`,
    text: `${item.summary} · ${item.priority} priority`,
    when: "",
    href: `/email?account=${encodeURIComponent(item.accountId)}&page=${item.page}&message=${encodeURIComponent(item.id)}`,
  }));
  const activity = emailFilter
    ? [...mailboxActivity, ...alertActivity]
    : filter === "All"
      ? [...mailboxActivity, ...alertActivity, ...hotelActivity].slice(0, 40)
      : hotelActivity;
  const eventColumns: Column<IntegrationEventRecord>[] = [
    { key: "source", header: "Source" },
    { key: "platform", header: "Platform" },
    { key: "externalRef", header: "Reference" },
    { key: "status", header: "Result", renderCell: (row) => <StatusBadge status={row.status} /> },
  ];
  const activityPlatforms = ["All", ...INTEGRATIONS.map((account) => account.name)];

  return (
    <div className="flex flex-col gap-6">
      <div data-tour-integrations className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Accounts and integrations</h1>
        <p className="mt-1 text-muted-foreground">
          Connect supported booking channels through Repull and manage the inboxes that receive reservation emails.
        </p>
      </div>
      <ul className="divide-y rounded-md border">
        {INTEGRATIONS.map((account) => {
          const current = (account.id === "email" && emailCount !== null
            ? (emailCount > 0 ? "connected" : "disconnected")
            : ((data.integrations && data.integrations[account.id]) || account.status)) as IntegrationStatus;
          return (
            <li key={account.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="font-medium">{account.name}</div>
                <p className="text-sm text-muted-foreground">
                  {account.id === "email" && emailCount !== null
                    ? `${emailCount} connected ${emailCount === 1 ? "inbox" : "inboxes"} · ${account.summary}`
                    : `${pathLabel(account.path)} · ${account.summary}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={statusLabel(current)} />
                {account.builtIn ? null : account.path === "email" ? (
                  <Button size="sm" variant="secondary" asChild>
                    <Link href="/email">{current === "disconnected" ? "Set up" : "Inbox"}</Link>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant={current === "disconnected" ? "default" : "destructive"}
                    onClick={() => void hotel().connectRepull(account.id, current !== "disconnected")}
                  >
                    {current === "disconnected" ? "Connect" : "Disconnect"}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle className="text-lg">Connected inboxes</CardTitle>
          <Button size="sm" variant="secondary" asChild>
            <Link href="/email">{emailAccounts.length ? "Open Email" : "Connect email"}</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {!emailReady ? <p className="text-sm text-muted-foreground">Loading inboxes…</p> : null}
          {emailReady && !emailAccounts.length ? (
            <p className="text-sm text-muted-foreground">
              No mailboxes connected yet. Use Email → Connect email for Gmail or IMAP.
            </p>
          ) : null}
          {emailAccounts.length ? (
            <ul className="divide-y rounded-md border">
              {emailAccounts.map((account) => (
                <li key={account.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{account.username}</p>
                    <p className="text-xs text-muted-foreground">
                      {account.authType === "google_oauth" ? "Google" : account.host} · {account.folder}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status="Connected" />
                    <Button size="sm" variant="secondary" asChild>
                      <Link href={`/email?account=${encodeURIComponent(account.id)}`}>Inbox</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          {emailAlerts.length ? (
            <p className="text-sm text-muted-foreground">
              {emailAlerts.length} flagged booking/inquiry alerts from connected inboxes.{" "}
              <Link href="/email" className="text-primary underline-offset-4 hover:underline">Review on Email</Link>
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Incoming events</h2>
        <p className="text-muted-foreground">
          Repull and email can report the same booking. InnSync keeps one copy, matched on the hotel, the platform and the booking reference.
        </p>
        <DataTable data={data.integrationEvents || []} columns={eventColumns} idKey="id" />
      </div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle className="text-lg">Inventory sync</CardTitle>
          <Button variant={drift.length ? "default" : "secondary"} onClick={() => hotel().resync()}>
            {drift.length ? `Resync ${drift.length}` : "All matched"}
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-muted-foreground">
            InnSync&apos;s room list is the truth. After each booking it pushes availability to every other channel.
          </p>
          {drift.length ? (
            <DataTable data={drift} columns={driftColumns} idKey="id" />
          ) : (
            <p className="font-semibold">All channels match InnSync.</p>
          )}
          <h3 className="text-base font-semibold">Recent availability pushes</h3>
          <DataTable
            data={jobs}
            columns={[
              { key: "channel", header: "Channel" },
              { key: "room_type", header: "Room type" },
              {
                key: "dates",
                header: "Dates",
                renderCell: (row) => `${formatDay(row.start_date)}–${formatDay(row.end_date)}`,
              },
              { key: "reason", header: "Reason" },
              { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
            ]}
            idKey="id"
          />
        </CardContent>
      </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Website booking engines</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-muted-foreground">
            Guests can book on the public page.{" "}
            <Link href="/book" className="text-primary underline-offset-4 hover:underline">
              Open the booking page
            </Link>
          </p>
          <DataTable
            data={data.engines}
            columns={[
              { key: "name", header: "Engine" },
              { key: "url", header: "Website" },
              { key: "method", header: "Method" },
              {
                key: "actions",
                header: "Actions",
                renderCell: (row) => (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void hotel().testEngine(row.id)}>
                      Test booking
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => hotel().removeEngine(row.id)}>
                      Remove
                    </Button>
                  </div>
                ),
              },
            ]}
            idKey="id"
          />
          <h3 className="text-base font-semibold">Connect an engine</h3>
          <Field>
            <FieldLabel htmlFor="engine-name">Name</FieldLabel>
            <Input id="engine-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Main website" />
          </Field>
          <Field>
            <FieldLabel htmlFor="engine-url">Website</FieldLabel>
            <Input id="engine-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.yourhotel.com" />
          </Field>
          <Field>
            <FieldLabel>Method</FieldLabel>
            <Select
              value={method}
              onValueChange={(value) => {
                if (value) setMethod(value);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="widget">InnSync booking widget</SelectItem>
                <SelectItem value="webhook">Existing engine sends webhooks</SelectItem>
                <SelectItem value="api">Existing engine API</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Button
            onClick={() => {
              if (hotel().addEngine(name.trim(), url.trim(), method)) {
                setName("");
                setUrl("");
              }
            }}
          >
            Connect
          </Button>
          {data.engineNotice ? <p className="font-mono text-xs">{noticeText(data.engineNotice)}</p> : null}
        </CardContent>
      </Card>
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Account activity</h2>
        <Field className="max-w-xs">
          <FieldLabel>Activity platform</FieldLabel>
          <Select value={filter} onValueChange={(value) => setFilter(value || "All")}>
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {activityPlatforms.map((platform) => (
                <SelectItem key={platform} value={platform}>
                  {platform}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {activity.length ? (
          <ul className="divide-y rounded-md border">
            {activity.map((item) => {
              const body = (
                <>
                  <div>
                    <div className="text-sm font-medium">{item.title}</div>
                    <p className="text-sm text-muted-foreground">{item.text}</p>
                  </div>
                  {item.when ? <span className="shrink-0 text-xs text-muted-foreground">{ago(item.when)}</span> : null}
                </>
              );
              return (
                <li key={item.id}>
                  {item.href ? (
                    <Link href={item.href} className="flex flex-col gap-1 p-3 hover:bg-muted/40 sm:flex-row sm:items-start sm:justify-between">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-muted-foreground">
            {emailFilter
              ? "No email inbox activity yet. Connect a mailbox on Email, then refresh this page."
              : "No activity yet."}
          </p>
        )}
      </div>
    </div>
  );
}

function noticeText(notice: { name: string; method: string; id: string; secret: string | null; endpoint: string }) {
  if (notice.method === "widget") return `${notice.name} is connected. Embed /booking-widget.js against ${notice.endpoint}, or send guests to /book.`;
  if (notice.method === "webhook")
    return `${notice.name} is connected. POST signed events to ${notice.endpoint}/inbound-webhook. Engine ${notice.id}. Secret: ${notice.secret}`;
  return `${notice.name} is connected. Polling this engine needs a connector. See docs/inventory-and-channels.md.`;
}

function DataTable<T extends Record<string, unknown>>({ data, columns, idKey }: { data: T[]; columns: Column<T>[]; idKey: keyof T }) {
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
            <TableRow key={String(row[idKey])}>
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
