"use client";

import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { hotel } from "@/lib/domain/engine";

type Method = "imap" | "forwarder" | "workspace";

const METHODS = [
  { value: "imap", label: "cPanel IMAP" },
  { value: "forwarder", label: "cPanel forwarder" },
  { value: "workspace", label: "Google or Microsoft 365" },
];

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
      })
      .catch(() => setNotice("Mailbox settings could not be loaded."));
  }, []);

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
    setNotice("Mailbox settings saved. The password stays on the server.");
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
    setBusy(false);
    setNotice(`Checked ${username}. ${data.queued} new, ${data.duplicates} already received, ${data.skipped} not booking mail.`);
  }

  return (
    <Card>
      <VStack gap={3}>
        <Heading level={2}>Hotel email</Heading>
        <Text color="secondary">OTA mail for reservations@khotels.ug is a fallback. Repull stays the primary connection for Airbnb, Booking.com and Vrbo.</Text>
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
  return "In cPanel, open Email Accounts, choose Connect Devices beside reservations@khotels.ug, and copy the incoming server, port 993, username and password. InnSync reads unread mail over SSL and leaves the message in the inbox.";
}
