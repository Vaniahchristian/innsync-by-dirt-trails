"use client";

import { useMemo, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { TextArea } from "@astryxdesign/core/TextArea";
import { StatusBadge } from "@/components/ui/status-badge";
import { hotel } from "@/lib/domain/engine";
import { ago } from "@/lib/domain/format";
import { PLATFORMS } from "@/lib/domain/types";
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

  if (!data.ready) return <Text color="secondary">Loading messages…</Text>;
  const current = data.messages.find((message) => message.id === selected) || rows[0] || null;

  return (
    <VStack gap={4}>
      <Heading level={1}>Messages and inquiries</Heading>
      <HStack gap={3} vAlign="end" wrap="wrap">
        <SegmentedControl label="Message filter" value={filter} onChange={setFilter} size="sm">
          {["All", "Urgent", "Consultations", "Resolved"].map((item) => <SegmentedControlItem key={item} value={item} label={item} />)}
        </SegmentedControl>
        <Selector label="Platform" size="sm" value={platform} options={["All", ...PLATFORMS]} onChange={(value) => setPlatform(value || "All")} />
      </HStack>
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <List>
          {rows.map((message) => (
            <ListItem
              key={message.id}
              label={message.subject}
              description={`${message.platform} · ${message.assignee} · ${ago(message.received_at)}`}
              isSelected={current?.id === message.id}
              onClick={() => { setSelected(message.id); setReply(""); }}
              endContent={<StatusBadge status={message.kind === "u" ? "Pending" : message.status} />}
            />
          ))}
        </List>
        <Card>
          {current ? (
            <VStack gap={3}>
              <Heading level={2}>{current.subject}</Heading>
              <Text color="secondary">{current.platform} · booking {current.booking_id || "—"}</Text>
              <VStack gap={2}>
                {current.thread.map((turn, index) => (
                  <Text key={index} color={turn[0] === "h" ? "primary" : "secondary"}>{turn[0] === "h" ? "Hotel: " : "Guest: "}{turn[1]}</Text>
                ))}
              </VStack>
              <TextArea label="Reply" value={reply} onChange={setReply} />
              <HStack gap={2} wrap="wrap">
                <Button label="Suggest a reply" variant="secondary" onClick={() => setReply(current.kind === "u" ? "Thank you for contacting us. We are checking our live availability and will confirm shortly." : "Thank you for your question. I will share the details from our approved hotel information shortly.")} />
                <Button label="Send" variant="primary" onClick={() => { hotel().replyToMessage(current.id, reply); setReply(""); }} />
                <Button label={current.status === "resolved" ? "Reopen" : "Mark resolved"} variant="secondary" onClick={() => hotel().toggleResolved(current.id)} />
              </HStack>
              <Selector label="Assignee" size="sm" value={current.assignee} options={["Unassigned", "Front Desk", "Manager"]} onChange={(value) => { if (value) hotel().assignMessage(current.id, value); }} />
              <Text type="supporting" color="secondary">Replies are saved here and are not sent to any booking platform. A suggestion never states a price or a free room without a live check.</Text>
            </VStack>
          ) : <Text color="secondary">Select a message.</Text>}
        </Card>
      </Grid>
    </VStack>
  );
}
