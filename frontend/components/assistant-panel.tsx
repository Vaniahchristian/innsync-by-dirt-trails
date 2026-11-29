"use client";

import { useState } from "react";
import { useEffect } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useHotel } from "@/lib/store/use-hotel";

type Turn = { question: string; answer: string };

export function AssistantPanel() {
  const data = useHotel();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void fetch("/api/auth/session").then((response) => setSignedIn(response.ok)).catch(() => setSignedIn(false));
  }, []);

  async function ask(value = question) {
    const next = value.trim();
    if (!next || busy || !data.ready) return;
    setBusy(true);
    setError("");
    setQuestion("");
    const briefing = await fetch("/api/email/triage", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { highlights: [] })
      .catch(() => ({ highlights: [] }));
    const context = JSON.stringify({
      asOf: new Date().toISOString(),
      bookings: data.bookings.slice(0, 80).map(({ id, platform, guest, room, room_unit, check_in, check_out, status, payment, amount }) => ({ id, platform, guest, room, room_unit, check_in, check_out, status, payment, amount })),
      messages: data.messages.slice(0, 80).map(({ id, platform, subject, body, status, received_at }) => ({ id, platform, subject, body: body.slice(0, 300), status, received_at })),
      roomUnits: data.units,
      roomTypes: data.roomTypes,
      payments: data.payments.slice(0, 60).map(({ id, booking_id, amount, status, created_at }) => ({ id, booking_id, amount, status, created_at })),
      recentActivity: data.activity.slice(0, 40).map(({ id, platform, type, text, created_at }) => ({ id, platform, type, text, created_at })),
      integrations: data.integrations,
      syncs: data.syncs.slice(0, 25),
      emailHighlights: Array.isArray(briefing.highlights) ? briefing.highlights : [],
    }).slice(0, 24000);
    try {
      const response = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: next, context }) });
      const started = await response.json();
      if (!response.ok || !started.id) throw new Error(started.error || "Could not start the assistant.");
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const check = await fetch(`/api/assistant?id=${encodeURIComponent(started.id)}`, { cache: "no-store" });
        const job = await check.json();
        if (!check.ok || job.status === "failed") throw new Error(job.error || "Assistant failed.");
        if (job.status === "complete") {
          setTurns((previous) => [...previous, { question: next, answer: job.answer || "No answer was returned." }]);
          return;
        }
      }
      throw new Error("The answer is taking longer than expected. Please try again.");
    } catch (cause) {
      setQuestion(next);
      setError(cause instanceof Error ? cause.message : "Assistant failed.");
    } finally {
      setBusy(false);
    }
  }

  return <Sheet>
    <SheetTrigger asChild><Button variant="outline" size="sm" className="gap-2"><Sparkles className="size-4" /> Ask InnSync</Button></SheetTrigger>
    <SheetContent side="right" className="flex w-full flex-col p-5 sm:max-w-md">
      <SheetHeader className="flex flex-row items-center justify-between"><SheetTitle>InnSync assistant</SheetTitle>{signedIn ? <Button variant="ghost" size="sm" onClick={() => { void fetch("/api/auth/session", { method: "DELETE" }).then(() => { setSignedIn(false); setTurns([]); }); }}>Sign out</Button> : null}</SheetHeader>
      {!signedIn ? <div className="mt-4 rounded-lg border p-4 text-sm"><p className="mb-3">Sign in with a staff account to ask about company records.</p><Button asChild><Link href="/sign-in">Sign in</Link></Button></div> : null}
      {signedIn ? <>
      <p className="text-sm text-muted-foreground">Ask about bookings, messages, rooms, payments, and connection activity. Answers use the records currently loaded in this workspace.</p>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-4" aria-live="polite">
        {!turns.length ? <div className="space-y-2">
          {["What needs attention today?", "Which bookings are arriving today?", "Are there any failed syncs?"].map((prompt) =>
            <Button key={prompt} variant="secondary" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => void ask(prompt)} disabled={busy}>{prompt}</Button>)}
        </div> : null}
        {turns.map((turn, index) => <div key={index} className="space-y-2 text-sm">
          <p className="rounded-lg bg-muted p-3 font-medium">{turn.question}</p>
          <p className="whitespace-pre-wrap rounded-lg border p-3">{turn.answer}</p>
        </div>)}
        {busy ? <p className="text-sm text-muted-foreground">Checking the latest records…</p> : null}
        {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void ask(); }} className="flex gap-2">
        <Input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about your operations…" aria-label="Ask InnSync" maxLength={1000} />
        <Button type="submit" disabled={busy || !question.trim()}>Ask</Button>
      </form>
      </> : null}
    </SheetContent>
  </Sheet>;
}
