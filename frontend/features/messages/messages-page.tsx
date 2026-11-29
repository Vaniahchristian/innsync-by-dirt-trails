"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { hotel } from "@/lib/domain/engine";
import { ago } from "@/lib/domain/format";
import { REPULL_PLATFORMS } from "@/lib/integrations/catalog";
import { useHotel } from "@/lib/store/use-hotel";

export function MessagesPage() {
  const data = useHotel();
  const [filter, setFilter] = useState("All");
  const [platform, setPlatform] = useState("All");
  const [selected, setSelected] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const rows = useMemo(() => {
    return data.messages
      .filter((message) => platform === "All" || message.platform === platform)
      .filter((message) => {
        if (filter === "All") return true;
        if (filter === "Resolved") return message.status === "resolved";
        if (message.status !== "open") return false;
        return filter === "Urgent" ? message.kind === "u" : message.kind === "c";
      })
      .sort((a, b) => +new Date(b.received_at) - +new Date(a.received_at));
  }, [data.messages, filter, platform]);

  if (!data.ready) return <p className="text-sm text-muted-foreground">Loading messages…</p>;
  const current = data.messages.find((message) => message.id === selected) || rows[0] || null;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Messages and inquiries</h1>
      <div className="flex flex-wrap items-end gap-3">
        <Field className="min-w-[140px]">
          <FieldLabel>Messages</FieldLabel>
          <Select value={filter} onValueChange={(value) => setFilter(value || "All")}>
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["All", "Urgent", "Consultations", "Resolved"].map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field className="min-w-[140px]">
          <FieldLabel>Platform</FieldLabel>
          <Select value={platform} onValueChange={(value) => setPlatform(value || "All")}>
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["All", ...REPULL_PLATFORMS].map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <div className="divide-y rounded-xl border bg-card">
          {rows.map((message) => (
            <button
              key={message.id}
              type="button"
              className={cn(
                "flex w-full items-start justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted/50",
                current?.id === message.id && "bg-muted",
              )}
              onClick={() => {
                setSelected(message.id);
                setReply("");
              }}
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{message.subject}</p>
                <p className="text-xs text-muted-foreground">
                  {message.platform} · {message.assignee} · {ago(message.received_at)}
                </p>
              </div>
              <StatusBadge status={message.kind === "u" ? "Pending" : message.status} />
            </button>
          ))}
        </div>

        <Card>
          <CardContent className="pt-5">
            {current ? (
              <div className="flex flex-col gap-3">
                <h2 className="text-lg font-semibold">{current.subject}</h2>
                <p className="text-sm text-muted-foreground">
                  {current.platform} · booking {current.booking_id || "—"}
                </p>
                <div className="flex flex-col gap-2 text-sm">
                  {current.thread.map((turn, index) => (
                    <p key={index} className={turn[0] === "h" ? "text-foreground" : "text-muted-foreground"}>
                      {turn[0] === "h" ? "Hotel: " : "Guest: "}
                      {turn[1]}
                    </p>
                  ))}
                </div>
                <Field>
                  <FieldLabel>Reply</FieldLabel>
                  <Textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={4} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setReply(
                        current.kind === "u"
                          ? "Thank you for contacting us. We are checking our live availability and will confirm shortly."
                          : "Thank you for your question. I will share the details from our approved hotel information shortly.",
                      )
                    }
                  >
                    Suggest a reply
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      hotel().replyToMessage(current.id, reply);
                      setReply("");
                    }}
                  >
                    Send
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => hotel().toggleResolved(current.id)}>
                    {current.status === "resolved" ? "Reopen" : "Mark resolved"}
                  </Button>
                </div>
                <Field className="max-w-xs">
                  <FieldLabel>Assignee</FieldLabel>
                  <Select
                    value={current.assignee}
                    onValueChange={(value) => {
                      if (value) hotel().assignMessage(current.id, value);
                    }}
                  >
                    <SelectTrigger size="sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["Unassigned", "Front Desk", "Manager"].map((item) => (
                        <SelectItem key={item} value={item}>
                          {item}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <p className="text-xs text-muted-foreground">
                  Replies are saved here and are not sent to any booking platform. A suggestion never states a price or a free room without a live check.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Select a message.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
