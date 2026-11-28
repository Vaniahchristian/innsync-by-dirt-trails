"use client";

import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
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
      <VStack gap={3}>
        <HStack hAlign="between" vAlign="center">
          <Heading level={2}>Hotel email</Heading>
          <StatusBadge status={passwordSet ? "Connected" : "Not connected"} />
        </HStack>
        <Text color="secondary">{passwordSet ? `${username} on ${host}` : "No mailbox is connected. Save an IMAP account to see its inbox here."}</Text>
        {passwordSet && method !== "forwarder" ? <Text weight="semibold">{inboxSummary || "Checking the inbox…"}</Text> : null}
        <Selector label="Method" value={method} options={METHODS} onChange={(value) => { if (value === "imap" || value === "forwarder" || value === "workspace") setMethod(value); }} />
        <Text color="secondary">{help(method)}</Text>
        {method === "forwarder" ? (
          <TextInput label="Inbound webhook" value={webhookUrl} onChange={() => undefined} isReadOnly />
        ) : (
          <>
            <TextInput label="Incoming mail server" value={host} onChange={setHost} />
            <TextInput label="IMAP port" value={port} onChange={setPort} inputMode="numeric" />
            <TextInput label="Username" value={username} onChange={setUsername} />
            <TextInput label="Password" value={password} onChange={setPassword} type="password" placeholder={passwordSet ? "Saved on the server. Enter a new one to replace it." : "Mailbox password or app password"} />
            <TextInput label="Folder" value={folder} onChange={setFolder} />
          </>
        )}
        <TextInput label="iCal feed" value={icalUrl} onChange={() => undefined} isReadOnly />
        <Text color="secondary">SiteMinder, Cloudbeds or any channel manager can read room blocks from the iCal feed. Date-only blocks stay aligned with InnSync.</Text>
        <Button label="Save mailbox" variant="primary" isDisabled={busy} onClick={() => void save()} />
        {method !== "forwarder" ? <Button label="Check mailbox" variant="secondary" isDisabled={busy} onClick={() => void poll()} /> : null}
        {notice ? <Text type="supporting">{notice}</Text> : null}
        {method !== "forwarder" && passwordSet ? (
          <VStack gap={2}>
            <Heading level={3}>Inbox</Heading>
            {inboxError ? <Text color="secondary">{inboxError}</Text> : null}
            {passwordSet && !inboxError && inbox.length === 0 && inboxSummary ? <Text color="secondary">This inbox has no messages.</Text> : null}
            {inbox.length ? (
              <List>
                {inbox.map((message) => (
                  <ListItem
                    key={message.id}
                    label={message.subject}
                    description={message.seen ? message.from : `${message.from} · Unread`}
                    endContent={message.date ? <Text type="supporting" color="secondary">{ago(message.date)}</Text> : undefined}
                  />
                ))}
              </List>
            ) : null}
          </VStack>
        ) : null}
      </VStack>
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
