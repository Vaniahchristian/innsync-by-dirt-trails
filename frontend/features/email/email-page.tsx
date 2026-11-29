"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ago } from "@/lib/domain/format";

interface Account { id: string; username: string; host: string; port: number; folder: string; passwordSet: boolean }
interface Message { id: string; from: string; subject: string; date: string; seen: boolean }
interface Highlight { id: string; category: string; summary: string; priority: string }

function InboxSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <VStack gap={3}>
      {Array.from({ length: rows }, (_, index) => (
        <HStack key={index} hAlign="between" vAlign="center" gap={3}>
          <VStack gap={1}>
            <Skeleton width={`${72 - (index % 4) * 8}%`} height={14} index={index} />
            <Skeleton width={`${48 - (index % 3) * 6}%`} height={12} index={index} />
          </VStack>
          <Skeleton width={44} height={12} index={index} />
        </HStack>
      ))}
    </VStack>
  );
}

function AccountSkeleton() {
  return (
    <VStack gap={2}>
      <Skeleton width="70%" height={14} index={0} />
      <Skeleton width="55%" height={12} index={1} />
    </VStack>
  );
}

function HighlightSkeleton() {
  return (
    <VStack gap={2}>
      <Skeleton width="90%" height={14} index={0} />
      <Skeleton width="65%" height={12} index={1} />
      <Skeleton width="80%" height={14} index={2} />
      <Skeleton width="50%" height={12} index={3} />
    </VStack>
  );
}

export function EmailPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsReady, setAccountsReady] = useState(false);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [unseen, setUnseen] = useState(0);
  const [page, setPage] = useState(1);
  const [loadedPage, setLoadedPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [total, setTotal] = useState(0);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("993");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [folder, setFolder] = useState("INBOX");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const refreshAccounts = useCallback(async () => {
    const response = await fetch("/api/email/accounts");
    const data = await response.json();
    const rows: Account[] = data.accounts || [];
    setAccounts(rows);
    setSelected((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id || "");
    setAccountsReady(true);
  }, []);

  useEffect(() => { void refreshAccounts().catch(() => { setAccountsReady(true); setNotice("Could not load email accounts."); }); }, [refreshAccounts]);
  useEffect(() => {
    if (!selected) {
      setMessages([]);
      setLoadedPage(1);
      setLoadingInbox(false);
      return;
    }
    let cancelled = false;
    setLoadingInbox(true);
    setNotice("");
    setHighlights([]);
    void fetch(`/api/email/inbox?id=${encodeURIComponent(selected)}&page=${page}`)
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (cancelled) return;
        if (!response.ok) throw new Error(data.error || "Could not read this inbox.");
        setMessages(data.messages || []);
        setUnseen(data.unseen || 0);
        setPages(data.pages || 0);
        setTotal(data.exists || 0);
        setLoadedPage(typeof data.page === "number" ? data.page : page);
        setLoadingInbox(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setMessages([]);
        setNotice(error.message);
        setLoadingInbox(false);
      });
    return () => { cancelled = true; };
  }, [selected, page]);

  async function analyze() {
    setAnalyzing(true);
    setNotice("");
    setHighlights([]);
    try {
      const response = await fetch("/api/email/triage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selected, page: loadedPage }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI analysis failed.");
      if (data.status === "complete") { setHighlights(data.highlights || []); return; }
      if (!data.id) throw new Error("Analysis did not start.");
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const check = await fetch(`/api/email/triage?id=${encodeURIComponent(data.id)}`, { cache: "no-store" });
        const job = await check.json();
        if (!check.ok || job.status === "failed") throw new Error(job.error || "AI analysis failed.");
        if (job.status === "complete") { setHighlights(job.highlights || []); return; }
      }
      throw new Error("Analysis is taking longer than expected. Try again shortly.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "AI analysis failed."); }
    finally { setAnalyzing(false); }
  }

  async function connect() {
    setBusy(true);
    const response = await fetch("/api/email/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ host, port: Number(port), username, password, folder }) });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setNotice(data.error || "Could not connect this account."); return; }
    setPassword(""); setAdding(false); setPage(1); setSelected(data.account.id);
    setNotice(`${data.account.username} connected.`);
    await refreshAccounts();
  }

  async function disconnect() {
    if (!selected) return;
    setBusy(true);
    const response = await fetch(`/api/email/accounts?id=${encodeURIComponent(selected)}`, { method: "DELETE" });
    setBusy(false);
    if (!response.ok) { setNotice("Could not remove this account."); return; }
    setMessages([]); setPage(1); setLoadedPage(1); setSelected(""); setNotice("Email account removed.");
    await refreshAccounts();
  }

  const active = accounts.find((account) => account.id === selected);
  const waiting = loadingInbox || (Boolean(selected) && page !== loadedPage);

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>Email</Heading>
          <Text color="secondary">Connected inboxes and the conversations that need attention.</Text>
        </VStack>
        <Button label={adding ? "Close" : "Connect email"} variant="primary" onClick={() => setAdding(!adding)} />
      </HStack>

      {adding ? (
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Connect an IMAP inbox</Heading>
            <Text color="secondary">Use an app password if your email provider requires one. Messages stay on your mail server.</Text>
            <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={3}>
              <TextInput label="Email address / username" value={username} onChange={setUsername} />
              <TextInput label="Incoming mail server" value={host} onChange={setHost} />
              <TextInput label="IMAP port" value={port} onChange={setPort} inputMode="numeric" />
              <TextInput label="Folder" value={folder} onChange={setFolder} />
              <TextInput label="Password or app password" value={password} onChange={setPassword} type="password" />
            </Grid>
            <Button label="Add inbox" variant="primary" isLoading={busy} onClick={() => void connect()} />
          </VStack>
        </Card>
      ) : null}

      {notice ? <Text type="supporting">{notice}</Text> : null}

      <Grid columns={{ minWidth: 280, max: 2, repeat: "fit" }} gap={4}>
        <VStack gap={2}>
          <Heading level={2}>Accounts</Heading>
          {!accountsReady ? <AccountSkeleton /> : null}
          {accountsReady && accounts.length ? (
            <List>
              {accounts.map((account) => (
                <ListItem
                  key={account.id}
                  label={account.username}
                  description={`${account.host} · ${account.folder}`}
                  isSelected={selected === account.id}
                  onClick={() => { setPage(1); setSelected(account.id); }}
                />
              ))}
            </List>
          ) : null}
          {accountsReady && !accounts.length ? <Text color="secondary">No email connected yet. Add an inbox to begin.</Text> : null}
          {active ? <Button label="Remove selected account" variant="secondary" isLoading={busy} onClick={() => void disconnect()} /> : null}
        </VStack>

        <VStack gap={2}>
          <Heading level={2}>{active ? `${active.username} · Inbox` : "Inbox"}</Heading>
          {active && !waiting ? <Text color="secondary">{unseen} unread · {total} messages · 10 per page</Text> : null}
          {active && waiting ? (
            <HStack gap={2} vAlign="center">
              <Skeleton width={72} height={12} index={0} />
              <Skeleton width={96} height={12} index={1} />
            </HStack>
          ) : null}
          {waiting ? <InboxSkeleton /> : null}
          {!waiting && messages.length ? (
            <List>
              {messages.map((message) => (
                <ListItem
                  key={message.id}
                  label={message.subject}
                  description={`${message.from}${message.seen ? "" : " · Unread"}`}
                  endContent={message.date ? <Text type="supporting" color="secondary">{ago(message.date)}</Text> : undefined}
                />
              ))}
            </List>
          ) : null}
          {!waiting && !messages.length ? (
            <Text color="secondary">{active ? "No messages to show." : "Select an account to see its inbox."}</Text>
          ) : null}
          {active && pages > 1 ? (
            <HStack gap={2} vAlign="center">
              <Button label="Previous" variant="secondary" isDisabled={waiting || loadedPage <= 1} onClick={() => setPage(loadedPage - 1)} />
              <Text type="supporting">Page {loadedPage} of {pages}</Text>
              <Button label="Next" variant="secondary" isDisabled={waiting || loadedPage >= pages} onClick={() => setPage(loadedPage + 1)} />
            </HStack>
          ) : null}
        </VStack>
      </Grid>

      <Card>
        <VStack gap={2}>
          <Heading level={2}>AI assistant</Heading>
          <Text color="secondary">Review the 10 messages on this page for booking requests and inquiries. No replies are sent.</Text>
          {active ? (
            <Button
              label="Analyze this page"
              variant="primary"
              isLoading={analyzing}
              isDisabled={waiting}
              onClick={() => void analyze()}
            />
          ) : null}
          {analyzing ? <HighlightSkeleton /> : null}
          {!analyzing && highlights.length ? (
            <List>
              {highlights.map((item) => (
                <ListItem
                  key={item.id}
                  label={item.summary}
                  description={`${item.category} · ${item.priority} priority · ${messages.find((message) => message.id === item.id)?.subject || "Email"}`}
                />
              ))}
            </List>
          ) : null}
          {!analyzing && !highlights.length ? (
            <Text color="secondary">{active ? "No highlights for this page yet." : "Connect an inbox to see highlights."}</Text>
          ) : null}
        </VStack>
      </Card>
    </VStack>
  );
}
