"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { hotel } from "@/lib/domain/engine";
import { ago } from "@/lib/domain/format";

type Method = "imap" | "forwarder" | "workspace";

const METHODS = [
  { value: "imap", label: "IMAP" },
  { value: "forwarder", label: "cPanel forwarder" },
  { value: "workspace", label: "Google or Microsoft 365" },
];

interface InboxRow {
  id: string;
  from: string;
  subject: string;
  date: string;
  seen: boolean;
}

export function MailboxCard() {
  const [method, setMethod] = useState<Method>("imap");
  const [host, setHost] = useState("mail.khotels.ug");
  const [port, setPort] = useState("993");
  const [username, setUsername] = useState("reservations@khotels.ug");
  const [password, setPassword] = useState("");
  const [folder, setFolder] = useState("INBOX");
  const [passwordSet, setPasswordSet] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [icalUrl, setIcalUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [inbox, setInbox] = useState<InboxRow[]>([]);
  const [inboxSummary, setInboxSummary] = useState("");
  const [inboxError, setInboxError] = useState("");

  useEffect(() => {
    void fetch("/api/integrations/mailbox")
      .then((response) => response.json())
      .then((data) => {
        setMethod(data.method || "imap");
        setHost(data.host || "mail.khotels.ug");
        setPort(String(data.port || 993));
        setUsername(data.username || "reservations@khotels.ug");
        setFolder(data.folder || "INBOX");
        setPasswordSet(Boolean(data.passwordSet));
        setWebhookUrl(`${window.location.origin}${data.webhookPath}`);
        setIcalUrl(`${window.location.origin}${data.icalPath}`);
        if (data.passwordSet) void loadInbox();
      })
      .catch(() => setNotice("Mailbox settings could not be loaded."));
  }, []);

  async function loadInbox() {
    const response = await fetch("/api/integrations/mailbox/inbox");
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      setInbox([]);
      setInboxSummary("");
      setInboxError(data.error || "The inbox could not be read.");
      return;
    }
    setInbox(Array.isArray(data.messages) ? data.messages : []);
    setInboxSummary(`${data.unseen || 0} unread of ${data.exists || 0}`);
    setInboxError("");
  }

  async function save() {
    setBusy(true);
    const response = await fetch("/api/integrations/mailbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ method, host, port: Number(port) || 993, username, folder, password }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setNotice("Settings were not saved.");
      return;
    }
    setPassword("");
    setPasswordSet(Boolean(data.passwordSet));
    setWebhookUrl(`${window.location.origin}${data.webhookPath}`);
    setIcalUrl(`${window.location.origin}${data.icalPath}`);
    setNotice(data.passwordSet ? `Connected to ${data.username}.` : "Mailbox settings saved.");
    if (data.passwordSet && method !== "forwarder") await loadInbox();
    void hotel().refreshIntegrations();
  }

  async function poll() {
    setBusy(true);
    const response = await fetch("/api/integrations/mailbox/poll", { method: "POST" });
    const data = await response.json();
    if (!response.ok) {
      setBusy(false);
      setNotice(data.error || "The mailbox could not be checked.");
      return;
    }
    await hotel().pullInbound();
    await loadInbox();
    setBusy(false);
    setNotice(`Checked ${username}. ${data.queued} new, ${data.duplicates} already received, ${data.skipped} not booking mail.`);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="text-lg">Hotel email</CardTitle>
        <StatusBadge status={passwordSet ? "Connected" : "Not connected"} />
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground">
          {passwordSet ? `${username} on ${host}` : "No mailbox is connected. Save an IMAP account to see its inbox here."}
        </p>
        {passwordSet && method !== "forwarder" ? <p className="font-semibold">{inboxSummary || "Checking the inbox…"}</p> : null}
        <Field>
          <FieldLabel>Method</FieldLabel>
          <Select
            value={method}
            onValueChange={(value) => {
              if (value === "imap" || value === "forwarder" || value === "workspace") setMethod(value);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {METHODS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <p className="text-sm text-muted-foreground">{help(method)}</p>
        {method === "forwarder" ? (
          <Field>
            <FieldLabel htmlFor="webhook-url">Inbound webhook</FieldLabel>
            <Input id="webhook-url" readOnly value={webhookUrl} />
          </Field>
        ) : (
          <>
            <Field>
              <FieldLabel htmlFor="mail-host">Incoming mail server</FieldLabel>
              <Input id="mail-host" value={host} onChange={(e) => setHost(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="mail-port">IMAP port</FieldLabel>
              <Input id="mail-port" inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="mail-user">Username</FieldLabel>
              <Input id="mail-user" value={username} onChange={(e) => setUsername(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="mail-pass">Password</FieldLabel>
              <Input
                id="mail-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={passwordSet ? "Saved on the server. Enter a new one to replace it." : "Mailbox password or app password"}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="mail-folder">Folder</FieldLabel>
              <Input id="mail-folder" value={folder} onChange={(e) => setFolder(e.target.value)} />
            </Field>
          </>
        )}
        <Field>
          <FieldLabel htmlFor="ical-url">iCal feed</FieldLabel>
          <Input id="ical-url" readOnly value={icalUrl} />
        </Field>
        <p className="text-sm text-muted-foreground">
          SiteMinder, Cloudbeds or any channel manager can read room blocks from the iCal feed. Date-only blocks stay aligned with InnSync.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => void save()}>
            Save mailbox
          </Button>
          {method !== "forwarder" ? (
            <Button variant="secondary" disabled={busy} onClick={() => void poll()}>
              Check mailbox
            </Button>
          ) : null}
        </div>
        {notice ? <p className="text-xs">{notice}</p> : null}
        {method !== "forwarder" && passwordSet ? (
          <div className="flex flex-col gap-2 border-t pt-4">
            <h3 className="text-base font-semibold">Inbox</h3>
            {inboxError ? <p className="text-muted-foreground">{inboxError}</p> : null}
            {passwordSet && !inboxError && inbox.length === 0 && inboxSummary ? (
              <p className="text-muted-foreground">This inbox has no messages.</p>
            ) : null}
            {inbox.length ? (
              <ul className="divide-y rounded-md border">
                {inbox.map((message) => (
                  <li key={message.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{message.subject}</div>
                      <p className="text-sm text-muted-foreground">
                        {message.seen ? message.from : `${message.from} · Unread`}
                      </p>
                    </div>
                    {message.date ? <span className="shrink-0 text-xs text-muted-foreground">{ago(message.date)}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function help(method: Method) {
  if (method === "forwarder") {
    return "In cPanel, forward a copy of reservations@khotels.ug to your Resend inbound address and point Resend at the webhook below. The original message still arrives in Roundcube or Outlook.";
  }
  if (method === "workspace") {
    return "Forward mail from booking.com, expediapartnercentral.com, agoda.com and safaribookings.com to the webhook, or sign in with an app password at imap.gmail.com or outlook.office365.com on port 993.";
  }
  return "Use the incoming server on port 993. cPanel shows it under Connect Devices. IONOS uses imap.ionos.com. InnSync reads the inbox over SSL and leaves each message there.";
}