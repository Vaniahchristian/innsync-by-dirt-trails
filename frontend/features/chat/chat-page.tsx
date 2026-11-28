"use client";

import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextInput } from "@astryxdesign/core/TextInput";
import { STAFF } from "@/lib/domain/constants";
import { channelsFor, hotel } from "@/lib/domain/engine";
import { ago } from "@/lib/domain/format";
import { useHotel } from "@/lib/store/use-hotel";

const REF = /\b(?:BDC|EXP|RSV|TRP|WEB|WLK|TRI|ABB|HCM|GHA)-\d{4}\b/;

export function ChatPage() {
  const data = useHotel();
  const channels = channelsFor(data.role);
  const [channel, setChannel] = useState(channels[0]?.id || "ops");
  const [draft, setDraft] = useState("");
  const active = channels.some((item) => item.id === channel) ? channel : channels[0]?.id;

  useEffect(() => {
    if (active) hotel().markChannelRead(active);
  }, [active, data.chat.length]);

  if (!data.ready) return <Text color="secondary">Loading team chat…</Text>;
  const messages = data.chat.filter((message) => message.channel === active).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at));
  const title = channels.find((item) => item.id === active)?.name || "Team chat";

  function send() {
    if (!active) return;
    hotel().sendChat(active, draft);
    setDraft("");
  }

  return (
    <VStack gap={4}>
      <Heading level={1}>Team chat</Heading>
      <Text color="secondary">Chatting as {data.role}, {STAFF[data.role]}. Demo roles follow the sidebar. {data.live ? "Live messages are stored in Supabase." : "Teammate replies on the finance channel are simulated."}</Text>
      <Grid columns={{ minWidth: 280, max: 2, repeat: "fit" }} gap={4}>
        <List header={<Heading level={2}>Channels</Heading>}>
          {channels.map((item) => {
            const unread = data.chat.filter((message) => message.channel === item.id && message.role !== data.role && +new Date(message.created_at) > (data.lastRead[item.id] || 0)).length;
            return <ListItem key={item.id} label={item.name} description={unread ? `${unread} unread` : "Open"} isSelected={item.id === active} onClick={() => setChannel(item.id)} />;
          })}
        </List>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>{title}</Heading>
            <List>
              {messages.map((message) => (
                <ListItem key={message.id} label={`${message.sender} · ${message.role}`} description={<ChatText text={message.text} />} endContent={<Text type="supporting" color="secondary">{ago(message.created_at)}</Text>} />
              ))}
            </List>
            {messages.length === 0 ? <Text color="secondary">No messages yet.</Text> : null}
            <HStack gap={2} vAlign="end">
              <TextInput label="Message" value={draft} onChange={setDraft} onEnter={send} placeholder="Write a message. A booking reference becomes a link." />
              <Button label="Send" variant="primary" onClick={send} />
            </HStack>
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}

function ChatText({ text }: { text: string }) {
  const parts = text.split(new RegExp(`(${REF.source})`, "g"));
  return parts.map((part, index) => REF.test(part) ? <Link key={index} as={NextLink} href={`/bookings?ref=${part}`}>{part}</Link> : <Text key={index} display="inline">{part}</Text>);
}
