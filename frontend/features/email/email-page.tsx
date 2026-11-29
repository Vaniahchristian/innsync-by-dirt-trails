"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { EmailBriefing } from "@/components/email-briefing";
import { ago } from "@/lib/domain/format";
import { flagFromKeywords, mergeKeywordFlags } from "@/lib/integrations/email-keywords";

interface Account { id: string; username: string; host: string; port: number; folder: string; passwordSet: boolean; authType?: string }
interface Message { id: string; from: string; subject: string; date: string; seen: boolean }
interface MessageDetail {
  id: string;
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  date: string;
  seen: boolean;
  text: string;
}
interface Highlight { id: string; category: string; summary: string; priority: string; draftReply?: string }
type Feedback = { status: "info" | "warning" | "error" | "success"; title: string; description?: string };

function feedbackVariant(status: Feedback["status"]): "default" | "destructive" | "success" | "warning" | "info" {
  if (status === "error") return "destructive";
  if (status === "success") return "success";
  if (status === "warning") return "warning";
  return "info";
}

function flagVariant(category: string): "default" | "success" | "warning" | "info" | "destructive" | "secondary" {
  if (category === "booking") return "info";
  if (category === "inquiry") return "warning";
  if (category === "cancellation" || category === "urgent") return "destructive";
  return "secondary";
}

function InboxSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center justify-between gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <Skeleton className="h-3.5" style={{ width: `${72 - (index % 4) * 8}%` }} />
            <Skeleton className="h-3" style={{ width: `${48 - (index % 3) * 6}%` }} />
          </div>
          <Skeleton className="h-3 w-11" />
        </div>
      ))}
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-3.5 w-[70%]" />
      <Skeleton className="h-3 w-[55%]" />
    </div>
  );
}

function HighlightSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-3.5 w-[90%]" />
      <Skeleton className="h-3 w-[65%]" />
      <Skeleton className="h-3.5 w-[80%]" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

function FeedbackBanner({ feedback, onDismiss }: { feedback: Feedback; onDismiss: () => void }) {
  return (
    <Alert variant={feedbackVariant(feedback.status)} className="relative pr-12">
      <AlertTitle>{feedback.title}</AlertTitle>
      {feedback.description ? <AlertDescription>{feedback.description}</AlertDescription> : null}
      <Button type="button" variant="ghost" size="sm" className="absolute top-2 right-2 h-8 px-2 text-xs" onClick={onDismiss}>
        Dismiss
      </Button>
    </Alert>
  );
}

export function EmailPage() {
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
  const [scanning, setScanning] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [draftingId, setDraftingId] = useState<string | null>(null);
  const [host, setHost] = useState("");
  const [port, setPort] = useState("993");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [folder, setFolder] = useState("INBOX");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [signInRequired, setSignInRequired] = useState(false);
  const [openMessageId, setOpenMessageId] = useState<string | null>(null);
  const [messageDetail, setMessageDetail] = useState<MessageDetail | null>(null);
  const [loadingMessage, setLoadingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);

  function announce(next: Feedback) {
    setFeedback(next);
    const body = next.description ? `${next.title} ${next.description}` : next.title;
    if (next.status === "error") toast.error(body, { id: next.title });
    else if (next.status === "success") toast.success(body, { id: next.title });
    else toast.info(body, { id: next.title });
  }

  const refreshAccounts = useCallback(async () => {
    const response = await fetch("/api/email/accounts");
    if (response.status === 401) {
      setSignInRequired(true);
      setAccountsReady(true);
      return;
    }
    if (!response.ok) throw new Error("Could not load accounts.");
    setSignInRequired(false);
    const data = await response.json();
    const rows: Account[] = data.accounts || [];
    setAccounts(rows);
    setSelected((current) => (rows.some((row) => row.id === current) ? current : rows[0]?.id || ""));
    setAccountsReady(true);
  }, []);

  const applyHighlights = useCallback((rows: Highlight[], messagesForKeywords: Message[] = []) => {
    const merged = mergeKeywordFlags(rows, flagFromKeywords(messagesForKeywords)) as Highlight[];
    setHighlights(merged);
    setDrafts((current) => {
      const next = { ...current };
      for (const row of merged) {
        if (next[row.id] === undefined) next[row.id] = row.draftReply || "";
      }
      return next;
    });
  }, []);

  const scanPage = useCallback(async (accountId: string, pageNumber: number, pageMessages: Message[] = [], silent = false) => {
    if (!accountId) return;
    // Instant subject/sender flags so "Booking …" never waits on AI or a stale empty cache.
    applyHighlights([], pageMessages);
    setScanning(true);
    try {
      const response = await fetch("/api/email/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: accountId, page: pageNumber }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not flag messages.");
      if (data.status === "complete") {
        applyHighlights(data.highlights || [], pageMessages);
        if (!silent && (data.highlights?.length || flagFromKeywords(pageMessages).length)) {
          const total = mergeKeywordFlags(data.highlights || [], flagFromKeywords(pageMessages)).length;
          announce({
            status: "success",
            title: "Flags ready",
            description: `${total} booking or inquiry alerts on this page.`,
          });
        }
        return;
      }
      if (!data.id) throw new Error("Flagging did not start.");
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const check = await fetch(`/api/email/triage?id=${encodeURIComponent(data.id)}`, { cache: "no-store" });
        const job = await check.json();
        if (!check.ok || job.status === "failed") throw new Error(job.error || "Could not flag messages.");
        if (job.status === "complete") {
          applyHighlights(job.highlights || [], pageMessages);
          if (!silent && (job.highlights?.length || flagFromKeywords(pageMessages).length)) {
            const total = mergeKeywordFlags(job.highlights || [], flagFromKeywords(pageMessages)).length;
            announce({
              status: "success",
              title: "Flags ready",
              description: `${total} booking or inquiry alerts on this page.`,
            });
          }
          return;
        }
      }
      throw new Error("Flagging is taking longer than expected.");
    } catch (error) {
      // Keep subject keyword flags even when triage fails.
      applyHighlights([], pageMessages);
      if (!silent) {
        announce({
          status: "error",
          title: "Flagging failed",
          description: error instanceof Error ? error.message : "Could not flag messages.",
        });
      }
    } finally {
      setScanning(false);
    }
  }, [applyHighlights]);

  useEffect(() => {
    void refreshAccounts().catch(() => {
      setAccountsReady(true);
      setFeedback({ status: "error", title: "Accounts unavailable", description: "Could not load the connected email list." });
      toast.error("Could not load the connected email list.", { id: "accounts-unavailable" });
    });
    void fetch("/api/email/google/status")
      .then((response) => response.json())
      .then((data) => setGoogleReady(Boolean(data.configured)))
      .catch(() => setGoogleReady(false));
  }, [refreshAccounts]);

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
    const account = searchParams.get("account");
    const requestedPage = Number(searchParams.get("page"));
    const deepLinkMessage = searchParams.get("message");
    if (account && accounts.some((item) => item.id === account)) {
      setSelected(account);
      setPage(Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
    }
    if (deepLinkMessage) setOpenMessageId(deepLinkMessage);
  }, [accounts, searchParams]);

  useEffect(() => {
    if (!selected || !openMessageId) {
      setMessageDetail(null);
      setMessageError(null);
      setLoadingMessage(false);
      return;
    }
    let cancelled = false;
    setLoadingMessage(true);
    setMessageError(null);
    setMessageDetail(null);
    void fetch(`/api/email/message?account=${encodeURIComponent(selected)}&message=${encodeURIComponent(openMessageId)}`)
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (cancelled) return;
        if (!response.ok) throw new Error(data.error || "Could not open this message.");
        setMessageDetail(data.message as MessageDetail);
        setLoadingMessage(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setMessageError(error instanceof Error ? error.message : "Could not open this message.");
        setLoadingMessage(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, openMessageId]);

  useEffect(() => {
    if (!selected) {
      setMessages([]);
      setLoadedPage(1);
      setPages(0);
      setTotal(0);
      setUnseen(0);
      setLoadingInbox(false);
      setInboxError(null);
      setHighlights([]);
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
        const nextMessages: Message[] = data.messages || [];
        setMessages(nextMessages);
        setUnseen(data.unseen || 0);
        setPages(data.pages || 0);
        setTotal(data.exists || 0);
        const nextPage = typeof data.page === "number" ? data.page : page;
        setLoadedPage(nextPage);
        setLoadingInbox(false);
        void scanPage(selected, nextPage, nextMessages, true);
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
        toast.error(message, { id: "inbox-error" });
      });
    return () => {
      cancelled = true;
    };
  }, [selected, page, scanPage]);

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
    toast.info(`Checking ${nextUser}…`, { id: "connect-progress" });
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
  const flagsById = new Map(highlights.map((item) => [item.id, item]));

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

  async function generateDraft(item: Highlight) {
    if (!selected) return;
    setDraftingId(item.id);
    try {
      const response = await fetch("/api/email/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selected, messageId: item.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Could not generate draft.");
      const draft = typeof data.draftReply === "string" ? data.draftReply : "";
      if (!draft.trim()) throw new Error("AI returned an empty draft.");
      setDrafts((current) => ({ ...current, [item.id]: draft }));
      announce({ status: "success", title: "Draft ready", description: "Review the reply, then approve & send." });
    } catch (error) {
      announce({
        status: "error",
        title: "Draft failed",
        description: error instanceof Error ? error.message : "Could not generate draft.",
      });
    } finally {
      setDraftingId(null);
    }
  }

  async function sendDraft(item: Highlight) {
    const body = (drafts[item.id] || "").trim();
    if (!selected || !body) {
      announce({ status: "error", title: "Draft empty", description: "Generate or edit a draft before approving send." });
      return;
    }
    setSendingId(item.id);
    try {
      const response = await fetch("/api/email/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId: selected, messageId: item.id, body }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Could not send reply.");
      announce({
        status: "success",
        title: "Reply sent",
        description: data.to ? `Sent to ${data.to}.` : "Approved reply was sent.",
      });
      setHighlights((rows) => rows.filter((row) => row.id !== item.id));
      setDrafts((current) => {
        const next = { ...current };
        delete next[item.id];
        return next;
      });
    } catch (error) {
      announce({
        status: "error",
        title: "Send failed",
        description: error instanceof Error ? error.message : "Could not send reply.",
      });
    } finally {
      setSendingId(null);
    }
  }

  function discardDraft(id: string) {
    setHighlights((rows) => rows.filter((row) => row.id !== id));
    setDrafts((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  return (
    <div data-tour-email className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Email</h1>
          <p className="text-sm text-muted-foreground">
            Open any message for full details. AI flags bookings and inquiries, then drafts replies for staff approval.
          </p>
        </div>
        <Button onClick={() => { setAdding(!adding); if (!adding) setFeedback(null); }}>{adding ? "Close" : "Connect email"}</Button>
      </div>

      {feedback ? <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} /> : null}

      {signInRequired ? (
        <Alert variant="info">
          <AlertTitle>Staff sign-in required</AlertTitle>
          <AlertDescription>
            <Link href="/sign-in" className="underline">Sign in</Link> to view connected inboxes and email alerts.
          </AlertDescription>
        </Alert>
      ) : null}

      <EmailBriefing />

      {adding ? (
        <Card>
          <CardContent className="flex flex-col gap-3 pt-5">
            <h2 className="text-lg font-semibold">Connect an inbox</h2>
            <p className="text-sm text-muted-foreground">
              Gmail and Google Workspace can use Sign in with Google. IONOS, cPanel, Microsoft 365 and other IMAP hosts still use server, username and password.
            </p>
            {googleReady ? (
              <div className="flex flex-col gap-2">
                <Button asChild>
                  <a href="/api/email/google/start">Connect with Google</a>
                </Button>
                <p className="text-xs text-muted-foreground">Recommended for Gmail. No app password needed.</p>
              </div>
            ) : (
              <Alert variant="info">
                <AlertTitle>Google sign-in is not configured yet</AlertTitle>
                <AlertDescription>
                  Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Connect with Google. IMAP still works below.
                </AlertDescription>
              </Alert>
            )}
            <h3 className="text-base font-semibold">Other email with IMAP</h3>
            <p className="text-sm text-muted-foreground">
              For IONOS and similar hosts, enter the incoming server details. For Gmail without OAuth, use an app password on imap.gmail.com.
            </p>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
              <Field>
                <FieldLabel>Email address / username</FieldLabel>
                <Input value={username} onChange={(event) => setUsername(event.target.value)} />
              </Field>
              <Field>
                <FieldLabel>Incoming mail server</FieldLabel>
                <Input value={host} onChange={(event) => setHost(event.target.value)} />
              </Field>
              <Field>
                <FieldLabel>IMAP port</FieldLabel>
                <Input value={port} onChange={(event) => setPort(event.target.value)} inputMode="numeric" />
              </Field>
              <Field>
                <FieldLabel>Folder</FieldLabel>
                <Input value={folder} onChange={(event) => setFolder(event.target.value)} />
              </Field>
              <Field>
                <FieldLabel>Password or app password</FieldLabel>
                <Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </Field>
            </div>
            {busy ? <p className="text-xs text-muted-foreground">Checking the mail server. Keep this page open.</p> : null}
            <Button variant="secondary" disabled={busy} onClick={() => void connect()}>
              {busy ? "Connecting…" : "Add IMAP inbox"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(280px,1fr))]">
        <div className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Accounts</h2>
          {!accountsReady ? <AccountSkeleton /> : null}
          {accountsReady && accounts.length ? (
            <div className="divide-y rounded-xl border bg-card">
              {accounts.map((account) => (
                <button
                  key={account.id}
                  type="button"
                  className={cn(
                    "flex w-full flex-col gap-0.5 px-4 py-3 text-left text-sm hover:bg-muted/50",
                    selected === account.id && "bg-muted",
                  )}
                  onClick={() => {
                    setPage(1);
                    setSelected(account.id);
                  }}
                >
                  <span className="font-medium">{account.username}</span>
                  <span className="text-xs text-muted-foreground">
                    {account.authType === "google_oauth" ? "Google" : account.host} · {account.folder}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          {accountsReady && !accounts.length ? (
            <p className="text-sm text-muted-foreground">No email connected yet. Add an inbox to begin.</p>
          ) : null}
          {active ? (
            <Button variant="secondary" disabled={busy} onClick={() => void disconnect()}>
              Remove selected account
            </Button>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{active ? `${active.username} · Inbox` : "Inbox"}</h2>
          {inboxError ? (
            <Alert variant="destructive" className="relative pr-12">
              <AlertTitle>Inbox unavailable</AlertTitle>
              <AlertDescription>{inboxError}</AlertDescription>
              <Button type="button" variant="ghost" size="sm" className="absolute top-2 right-2 h-8 px-2 text-xs" onClick={() => setInboxError(null)}>
                Dismiss
              </Button>
            </Alert>
          ) : null}
          {active && !waiting && !inboxError ? (
            <p className="text-sm text-muted-foreground">
              {unseen} unread · {total} messages · 10 per page
              {scanning ? " · Flagging…" : ""}
            </p>
          ) : null}
          {active && waiting ? (
            <div className="flex items-center gap-2">
              <Skeleton className="h-3 w-[72px]" />
              <Skeleton className="h-3 w-24" />
            </div>
          ) : null}
          {waiting ? <InboxSkeleton /> : null}
          {!waiting && !inboxError && messages.length ? (
            <div className="divide-y rounded-xl border bg-card">
              {messages.map((message) => {
                const flag = flagsById.get(message.id);
                const activeRow = openMessageId === message.id || searchParams.get("message") === message.id;
                return (
                  <button
                    key={message.id}
                    type="button"
                    onClick={() => setOpenMessageId(message.id)}
                    className={cn(
                      "flex w-full items-start justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted/50",
                      activeRow && "bg-accent",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={cn("truncate font-medium", !message.seen && "font-semibold")}>{message.subject}</p>
                        {flag ? <Badge variant={flagVariant(flag.category)}>{flag.category}</Badge> : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {message.from}
                        {!message.seen ? " · Unread" : ""}
                        {" · Open"}
                      </p>
                    </div>
                    {message.date ? <span className="shrink-0 text-xs text-muted-foreground">{ago(message.date)}</span> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
          {!waiting && !inboxError && !messages.length ? (
            <p className="text-sm text-muted-foreground">{active ? "No messages to show." : "Select an account to see its inbox."}</p>
          ) : null}
          {active && pages > 1 && !inboxError ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" disabled={waiting || loadedPage <= 1} onClick={() => setPage(loadedPage - 1)}>
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {loadedPage} of {pages}
              </span>
              <Button variant="secondary" size="sm" disabled={waiting || loadedPage >= pages} onClick={() => setPage(loadedPage + 1)}>
                Next
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Flagged messages & draft replies</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Booking and inquiry flags appear automatically. Press Generate draft, edit if needed, then Approve & send.
          </p>
          {scanning ? <HighlightSkeleton /> : null}
          {!scanning && highlights.length ? (
            <div className="flex flex-col gap-3">
              {highlights.map((item) => {
                const subject = messages.find((message) => message.id === item.id)?.subject || item.summary || "Email";
                const draftText = drafts[item.id] ?? "";
                const busy = draftingId === item.id || sendingId === item.id;
                return (
                  <div key={item.id} className="rounded-lg border p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={flagVariant(item.category)}>{item.category}</Badge>
                      <span className="text-xs text-muted-foreground">{item.priority} priority</span>
                    </div>
                    <p className="mt-2 text-sm font-medium">{subject}</p>
                    {item.summary && item.summary !== subject ? (
                      <p className="text-xs text-muted-foreground">{item.summary}</p>
                    ) : null}
                    <Field className="mt-3">
                      <FieldLabel>Draft reply</FieldLabel>
                      <Textarea
                        value={draftText}
                        onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                        rows={5}
                        placeholder="Press Generate draft to let AI write a reply. You can edit it before send."
                      />
                    </Field>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void generateDraft(item)}>
                        {draftingId === item.id ? "Generating…" : draftText.trim() ? "Regenerate draft" : "Generate draft"}
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || !draftText.trim()}
                        onClick={() => void sendDraft(item)}
                      >
                        {sendingId === item.id ? "Sending…" : "Approve & send"}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => discardDraft(item.id)}>
                        Discard
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
          {!scanning && !highlights.length ? (
            <p className="text-sm text-muted-foreground">
              {active ? "No booking or inquiry flags on this page yet." : "Connect an inbox to see flags."}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Sheet open={Boolean(openMessageId)} onOpenChange={(open) => { if (!open) setOpenMessageId(null); }}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <div className="shrink-0 border-b border-border px-5 py-4 pr-14">
            <SheetHeader className="gap-2 p-0 text-left">
              <SheetTitle className="text-left text-lg leading-snug">
                {messageDetail?.subject || messages.find((row) => row.id === openMessageId)?.subject || "Message"}
              </SheetTitle>
              {messageDetail && flagsById.get(messageDetail.id) ? (
                <Badge variant={flagVariant(flagsById.get(messageDetail.id)!.category)} className="w-fit">
                  {flagsById.get(messageDetail.id)!.category}
                </Badge>
              ) : null}
            </SheetHeader>
            {messageDetail ? (
              <dl className="mt-3 grid gap-1.5 text-sm">
                <div className="grid gap-0.5 sm:grid-cols-[4.5rem_1fr]">
                  <dt className="text-muted-foreground">From</dt>
                  <dd className="break-words">{messageDetail.from}</dd>
                </div>
                {messageDetail.to.length ? (
                  <div className="grid gap-0.5 sm:grid-cols-[4.5rem_1fr]">
                    <dt className="text-muted-foreground">To</dt>
                    <dd className="break-words">{messageDetail.to.join(", ")}</dd>
                  </div>
                ) : null}
                {messageDetail.cc.length ? (
                  <div className="grid gap-0.5 sm:grid-cols-[4.5rem_1fr]">
                    <dt className="text-muted-foreground">Cc</dt>
                    <dd className="break-words">{messageDetail.cc.join(", ")}</dd>
                  </div>
                ) : null}
                {messageDetail.date ? (
                  <div className="grid gap-0.5 sm:grid-cols-[4.5rem_1fr]">
                    <dt className="text-muted-foreground">Date</dt>
                    <dd>{new Date(messageDetail.date).toLocaleString()}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {loadingMessage ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : null}
            {messageError ? (
              <Alert variant="destructive">
                <AlertTitle>Could not open message</AlertTitle>
                <AlertDescription>{messageError}</AlertDescription>
              </Alert>
            ) : null}
            {messageDetail ? (
              <article className="max-w-prose">
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-foreground">
                  {messageDetail.text || "No readable text in this message."}
                </pre>
              </article>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
