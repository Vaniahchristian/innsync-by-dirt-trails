"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useToast } from "@astryxdesign/core/Toast";
import { ago } from "@/lib/domain/format";

interface Account { id: string; username: string; host: string; port: number; folder: string; passwordSet: boolean; authType?: string }
interface Message { id: string; from: string; subject: string; date: string; seen: boolean }
interface Highlight { id: string; category: string; summary: string; priority: string }
type Feedback = { status: "info" | "warning" | "error" | "success"; title: string; description?: string };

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
  const showToast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsReady, setAccountsReady] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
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
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [inboxError, setInboxError] = useState<string | null>(null);

  function announce(next: Feedback) {
    setFeedback(next);
    showToast({
      body: next.description ? `${next.title} ${next.description}` : next.title,
      type: next.status === "error" ? "error" : "info",
      uniqueID: next.title,
      isAutoHide: next.status !== "error",
    });
  }

  const refreshAccounts = useCallback(async () => {
    const response = await fetch("/api/email/accounts");
    const data = await response.json();
    const rows: Account[] = data.accounts || [];
    setAccounts(rows);
    setSelected((current) => rows.some((row) => row.id === current) ? current : rows[0]?.id || "");
    setAccountsReady(true);
  }, []);

  useEffect(() => {
    void refreshAccounts().catch(() => {
      setAccountsReady(true);
      setFeedback({ status: "error", title: "Accounts unavailable", description: "Could not load the connected email list." });
      showToast({ body: "Could not load the connected email list.", type: "error", uniqueID: "accounts-unavailable" });
    });
    void fetch("/api/email/google/status")
      .then((response) => response.json())
      .then((data) => setGoogleReady(Boolean(data.configured)))
      .catch(() => setGoogleReady(false));
  }, [refreshAccounts, showToast]);

  useEffect(() => {
    const status = searchParams.get("google");
    if (!status) return;
    const message = searchParams.get("message") || "";
    const id = searchParams.get("id") || "";
    if (status === "connected") {
      announce({ status: "success", title: "Gmail connected", description: "Sign in with Google finished. Loading the inbox." });
      setAdding(false);
      if (id) {
        setPage(1);
        setSelected(id);
      }
      void refreshAccounts();
    } else if (status === "error") {
      setAdding(true);
      announce({ status: "error", title: "Google sign-in failed", description: message || "Try Connect with Google again." });
    }
    router.replace("/email");
  }, [searchParams, refreshAccounts, router]);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      setLoadedPage(1);
      setPages(0);
      setTotal(0);
      setUnseen(0);
      setLoadingInbox(false);
      setInboxError(null);
      return;
    }
    let cancelled = false;
    setLoadingInbox(true);
    setInboxError(null);
    setHighlights([]);
    setMessages([]);
    setPages(0);
    setTotal(0);
    setUnseen(0);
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
        const message = error instanceof Error ? error.message : "Could not read this inbox.";
        setMessages([]);
        setPages(0);
        setTotal(0);
        setUnseen(0);
        setLoadedPage(page);
        setInboxError(message);
        setLoadingInbox(false);
        showToast({ body: message, type: "error", uniqueID: "inbox-error" });
      });
    return () => { cancelled = true; };
  }, [selected, page, showToast]);

  async function analyze() {
    setAnalyzing(true);
    setHighlights([]);
    announce({ status: "info", title: "Analyzing this page", description: "Reviewing the visible messages." });
    try {
      const response = await fetch("/api/email/triage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selected, page: loadedPage }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI analysis failed.");
      if (data.status === "complete") {
        setHighlights(data.highlights || []);
        announce({
          status: "success",
          title: data.highlights?.length ? "Analysis ready" : "No action items",
          description: data.highlights?.length ? `${data.highlights.length} highlights found on this page.` : "Nothing urgent stood out on this page.",
        });
        return;
      }
      if (!data.id) throw new Error("Analysis did not start.");
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const check = await fetch(`/api/email/triage?id=${encodeURIComponent(data.id)}`, { cache: "no-store" });
        const job = await check.json();
        if (!check.ok || job.status === "failed") throw new Error(job.error || "AI analysis failed.");
        if (job.status === "complete") {
          setHighlights(job.highlights || []);
          announce({
            status: "success",
            title: job.highlights?.length ? "Analysis ready" : "No action items",
            description: job.highlights?.length ? `${job.highlights.length} highlights found on this page.` : "Nothing urgent stood out on this page.",
          });
          return;
        }
      }
      throw new Error("Analysis is taking longer than expected. Try again shortly.");
    } catch (error) {
      announce({ status: "error", title: "Analysis failed", description: error instanceof Error ? error.message : "AI analysis failed." });
    } finally {
      setAnalyzing(false);
    }
  }

  async function connect() {
    const nextHost = host.trim();
    const nextUser = username.trim();
    const nextFolder = folder.trim() || "INBOX";
    const nextPort = Number(port) || 993;
    if (!nextUser || !nextHost || !password) {
      announce({
        status: "error",
        title: "Missing details",
        description: "Enter the email address, incoming mail server, and password.",
      });
      return;
    }
    setBusy(true);
    setFeedback({
      status: "info",
      title: "Checking the mail server",
      description: `Signing in to ${nextUser} on ${nextHost}. This can take a few seconds.`,
    });
    showToast({ body: `Checking ${nextUser}…`, type: "info", uniqueID: "connect-progress" });
    try {
      const response = await fetch("/api/email/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host: nextHost, port: nextPort, username: nextUser, password, folder: nextFolder }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        announce({
          status: "error",
          title: "Could not connect",
          description: typeof data.error === "string" ? data.error : "The mail server rejected this connection.",
        });
        return;
      }
      setPassword("");
      setAdding(false);
      setPage(1);
      setSelected(data.account.id);
      announce({
        status: "success",
        title: "Inbox connected",
        description: `${data.account.username} is ready. Loading messages now.`,
      });
      await refreshAccounts();
    } catch {
      announce({
        status: "error",
        title: "Could not connect",
        description: "The request failed before the mail server answered. Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  const active = accounts.find((account) => account.id === selected);
  const waiting = loadingInbox || (Boolean(selected) && page !== loadedPage);

  async function disconnect() {
    if (!selected) return;
    const label = active?.username || "this account";
    setBusy(true);
    setFeedback({ status: "info", title: "Removing account", description: `Disconnecting ${label}.` });
    try {
      const response = await fetch(`/api/email/accounts?id=${encodeURIComponent(selected)}`, { method: "DELETE" });
      if (!response.ok) {
        announce({ status: "error", title: "Could not remove account", description: "Try again in a moment." });
        return;
      }
      setMessages([]);
      setPage(1);
      setLoadedPage(1);
      setSelected("");
      setInboxError(null);
      announce({ status: "success", title: "Account removed", description: `${label} was disconnected.` });
      await refreshAccounts();
    } catch {
      announce({ status: "error", title: "Could not remove account", description: "The request failed. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>Email</Heading>
          <Text color="secondary">Connected inboxes and the conversations that need attention.</Text>
        </VStack>
        <Button label={adding ? "Close" : "Connect email"} variant="primary" onClick={() => { setAdding(!adding); if (!adding) setFeedback(null); }} />
      </HStack>

      {feedback ? (
        <Banner
          status={feedback.status}
          title={feedback.title}
          description={feedback.description}
          isDismissable
          onDismiss={() => setFeedback(null)}
        />
      ) : null}

      {adding ? (
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Connect an inbox</Heading>
            <Text color="secondary">Gmail and Google Workspace can use Sign in with Google. IONOS, cPanel, Microsoft 365 and other IMAP hosts still use server, username and password.</Text>
            {googleReady ? (
              <VStack gap={2}>
                <Button label="Connect with Google" variant="primary" href="/api/email/google/start" />
                <Text type="supporting">Recommended for Gmail. No app password needed.</Text>
              </VStack>
            ) : (
              <Banner
                status="info"
                title="Google sign-in is not configured yet"
                description="Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Connect with Google. IMAP still works below."
              />
            )}
            <Heading level={3}>Other email with IMAP</Heading>
            <Text color="secondary">For IONOS and similar hosts, enter the incoming server details. For Gmail without OAuth, use an app password on imap.gmail.com.</Text>
            <Grid columns={{ minWidth: 260, max: 2, repeat: "fit" }} gap={3}>
              <TextInput label="Email address / username" value={username} onChange={setUsername} />
              <TextInput label="Incoming mail server" value={host} onChange={setHost} />
              <TextInput label="IMAP port" value={port} onChange={setPort} inputMode="numeric" />
              <TextInput label="Folder" value={folder} onChange={setFolder} />
              <TextInput label="Password or app password" value={password} onChange={setPassword} type="password" />
            </Grid>
            {busy ? <Text type="supporting">Checking the mail server. Keep this page open.</Text> : null}
            <Button label={busy ? "Connecting…" : "Add IMAP inbox"} variant="secondary" isLoading={busy} onClick={() => void connect()} />
          </VStack>
        </Card>
      ) : null}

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
                  description={`${account.authType === "google_oauth" ? "Google" : account.host} · ${account.folder}`}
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
          {inboxError ? (
            <Banner
              status="error"
              title="Inbox unavailable"
              description={inboxError}
              isDismissable
              onDismiss={() => setInboxError(null)}
            />
          ) : null}
          {active && !waiting && !inboxError ? <Text color="secondary">{unseen} unread · {total} messages · 10 per page</Text> : null}
          {active && waiting ? (
            <HStack gap={2} vAlign="center">
              <Skeleton width={72} height={12} index={0} />
              <Skeleton width={96} height={12} index={1} />
            </HStack>
          ) : null}
          {waiting ? <InboxSkeleton /> : null}
          {!waiting && !inboxError && messages.length ? (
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
          {!waiting && !inboxError && !messages.length ? (
            <Text color="secondary">{active ? "No messages to show." : "Select an account to see its inbox."}</Text>
          ) : null}
          {active && pages > 1 && !inboxError ? (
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
              isDisabled={waiting || Boolean(inboxError)}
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
