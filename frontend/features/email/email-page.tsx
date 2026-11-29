"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { EmailBriefing } from "@/components/email-briefing";
import { ago } from "@/lib/domain/format";

interface Account { id: string; username: string; host: string; port: number; folder: string; passwordSet: boolean; authType?: string }
interface Message { id: string; from: string; subject: string; date: string; seen: boolean }
interface Highlight { id: string; category: string; summary: string; priority: string }
type Feedback = { status: "info" | "warning" | "error" | "success"; title: string; description?: string };

function feedbackVariant(status: Feedback["status"]): "default" | "destructive" | "success" | "warning" | "info" {
  if (status === "error") return "destructive";
  if (status === "success") return "success";
  if (status === "warning") return "warning";
  return "info";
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
  const [signInRequired, setSignInRequired] = useState(false);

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
    if (account && accounts.some((item) => item.id === account)) {
      setSelected(account);
      setPage(Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
    }
  }, [accounts, searchParams]);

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
        toast.error(message, { id: "inbox-error" });
      });
    return () => {
      cancelled = true;
    };
  }, [selected, page]);

  async function analyze() {
    setAnalyzing(true);
    setHighlights([]);
    announce({ status: "info", title: "Analyzing this page", description: "Reviewing the visible messages." });
    try {
      const response = await fetch("/api/email/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected, page: loadedPage }),
      });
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Email</h1>
          <p className="text-sm text-muted-foreground">Connected inboxes and the conversations that need attention.</p>
        </div>
        <Button onClick={() => { setAdding(!adding); if (!adding) setFeedback(null); }}>{adding ? "Close" : "Connect email"}</Button>
      </div>

      {feedback ? <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} /> : null}

      {signInRequired ? <Alert variant="info"><AlertTitle>Staff sign-in required</AlertTitle><AlertDescription><Link href="/sign-in" className="underline">Sign in</Link> to view connected inboxes and email highlights.</AlertDescription></Alert> : null}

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
              {messages.map((message) => (
                <div key={message.id} className={cn("flex items-start justify-between gap-3 px-4 py-3 text-sm", searchParams.get("message") === message.id && "bg-accent")}>
                  <div className="min-w-0">
                    <p className={cn("truncate font-medium", !message.seen && "font-semibold")}>{message.subject}</p>
                    <p className="text-xs text-muted-foreground">
                      {message.from}
                      {!message.seen ? " · Unread" : ""}
                    </p>
                  </div>
                  {message.date ? <span className="shrink-0 text-xs text-muted-foreground">{ago(message.date)}</span> : null}
                </div>
              ))}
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
          <CardTitle>AI assistant</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">Review the 10 messages on this page for booking requests and inquiries. No replies are sent.</p>
          {active ? (
            <Button disabled={analyzing || waiting || Boolean(inboxError)} onClick={() => void analyze()}>
              {analyzing ? "Analyzing…" : "Analyze this page"}
            </Button>
          ) : null}
          {analyzing ? <HighlightSkeleton /> : null}
          {!analyzing && highlights.length ? (
            <div className="divide-y rounded-lg border">
              {highlights.map((item) => (
                <div key={item.id} className="px-4 py-3 text-sm">
                  <p className="font-medium">{item.summary}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.category} · {item.priority} priority · {messages.find((message) => message.id === item.id)?.subject || "Email"}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
          {!analyzing && !highlights.length ? (
            <p className="text-sm text-muted-foreground">{active ? "No highlights for this page yet." : "Connect an inbox to see highlights."}</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
