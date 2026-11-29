"use client";

import { Fragment, useState, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useHotel } from "@/lib/store/use-hotel";

type Turn = { question: string; answer: string };

function inlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function AssistantAnswer({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").trim().split("\n");
  const nodes: ReactNode[] = [];
  let list: string[] = [];
  let prose: string[] = [];

  const flushProse = () => {
    if (!prose.length) return;
    const content = prose.join(" ").replace(/\s+/g, " ").trim();
    if (content) {
      nodes.push(
        <p key={`p-${nodes.length}`} className="leading-relaxed text-foreground/90">
          {inlineMarkdown(content)}
        </p>,
      );
    }
    prose = [];
  };

  const flushList = () => {
    if (!list.length) return;
    nodes.push(
      <ul key={`ul-${nodes.length}`} className="space-y-2">
        {list.map((item, index) => (
          <li key={index} className="rounded-md border border-border/70 bg-muted/30 px-3 py-2.5 leading-relaxed text-foreground/90">
            {inlineMarkdown(item)}
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  for (const line of lines) {
    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      flushProse();
      list.push(bullet[1].trim());
    } else if (!line.trim()) {
      flushList();
      flushProse();
    } else {
      flushList();
      prose.push(line.trim());
    }
  }
  flushList();
  flushProse();

  return <div className="space-y-3">{nodes}</div>;
}

export function AssistantPanel() {
  const data = useHotel();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function ask(value = question) {
    const next = value.trim();
    if (!next || busy || !data.ready) return;
    setBusy(true);
    setError("");
    setQuestion("");
    const briefing = await fetch("/api/email/triage", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { highlights: [] }))
      .catch(() => ({ highlights: [] }));
    const context = JSON.stringify({
      asOf: new Date().toISOString(),
      bookings: data.bookings.slice(0, 80).map(({ id, platform, guest, room, room_unit, check_in, check_out, status, payment, amount }) => ({
        id,
        platform,
        guest,
        room,
        room_unit,
        check_in,
        check_out,
        status,
        payment,
        amount,
      })),
      messages: data.messages.slice(0, 80).map(({ id, platform, subject, body, status, received_at }) => ({
        id,
        platform,
        subject,
        body: body.slice(0, 300),
        status,
        received_at,
      })),
      roomUnits: data.units,
      roomTypes: data.roomTypes,
      payments: data.payments.slice(0, 60).map(({ id, booking_id, amount, status, created_at }) => ({
        id,
        booking_id,
        amount,
        status,
        created_at,
      })),
      recentActivity: data.activity.slice(0, 40).map(({ id, platform, type, text, created_at }) => ({
        id,
        platform,
        type,
        text,
        created_at,
      })),
      integrations: data.integrations,
      syncs: data.syncs.slice(0, 25),
      emailHighlights: Array.isArray(briefing.highlights) ? briefing.highlights : [],
    }).slice(0, 24000);
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: next, context }),
      });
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

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Sparkles className="size-4" /> Ask InnSync
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <div className="border-b px-5 py-4">
          <SheetHeader className="space-y-1 text-left">
            <SheetTitle>InnSync assistant</SheetTitle>
          </SheetHeader>
          <p className="mt-2 text-sm text-muted-foreground">
            Ask about bookings, messages, rooms, payments, and connection activity.
          </p>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4" aria-live="polite">
          {!turns.length ? (
            <div className="space-y-2">
              {["What needs attention today?", "Which bookings are arriving today?", "Are there any failed syncs?"].map((prompt) => (
                <Button
                  key={prompt}
                  variant="secondary"
                  className="h-auto w-full justify-start whitespace-normal text-left"
                  onClick={() => void ask(prompt)}
                  disabled={busy}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          ) : null}
          {turns.map((turn, index) => (
            <div key={index} className="space-y-2 text-sm">
              <p className="rounded-lg bg-muted px-3 py-2.5 font-medium text-foreground">{turn.question}</p>
              <div className="rounded-lg border bg-background px-3 py-3">
                <AssistantAnswer text={turn.answer} />
              </div>
            </div>
          ))}
          {busy ? <p className="text-sm text-muted-foreground">Checking the latest records…</p> : null}
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ask();
          }}
          className="flex gap-2 border-t px-5 py-4"
        >
          <Input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask about your operations…"
            aria-label="Ask InnSync"
            maxLength={1000}
          />
          <Button type="submit" disabled={busy || !question.trim()}>
            Ask
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
