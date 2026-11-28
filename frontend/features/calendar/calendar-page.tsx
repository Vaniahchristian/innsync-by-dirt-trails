"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { List, ListItem } from "@astryxdesign/core/List";
import { monthName } from "@/lib/domain/format";
import { dstr } from "@/lib/domain/seed";
import { useHotel } from "@/lib/store/use-hotel";

export function CalendarPage() {
  const data = useHotel();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const [day, setDay] = useState(now.getDate());
  if (!data.ready) return <Text color="secondary">Loading the calendar…</Text>;

  const count = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const active = data.bookings.filter((booking) => booking.status !== "Cancelled");
  const iso = dstr(new Date(year, month, day).getTime());
  const arrivals = active.filter((booking) => booking.check_in === iso);
  const departures = active.filter((booking) => booking.check_out === iso);
  const staying = active.filter((booking) => booking.check_in <= iso && booking.check_out > iso);

  return (
    <VStack gap={4}>
      <Heading level={1}>Calendar · {monthName(new Date(year, month, 1))}</Heading>
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={2}>
            <Grid columns={7} gap={1}>
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((label) => <Text key={label} type="supporting" color="secondary">{label}</Text>)}
              {Array.from({ length: offset }, (_, index) => <Text key={"pad" + index}> </Text>)}
              {Array.from({ length: count }, (_, index) => {
                const date = index + 1;
                const key = dstr(new Date(year, month, date).getTime());
                const ins = active.filter((booking) => booking.check_in === key).length;
                return <Button key={date} label={ins ? `${date} · ${ins}` : String(date)} size="sm" variant={date === day ? "primary" : "ghost"} onClick={() => setDay(date)} />;
              })}
            </Grid>
          </VStack>
        </Card>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>{day} {now.toLocaleString("en-GB", { month: "long" })}</Heading>
            <HStack hAlign="between"><Text color="secondary">Arrivals</Text><Text weight="semibold">{arrivals.length}</Text></HStack>
            <HStack hAlign="between"><Text color="secondary">Departures</Text><Text weight="semibold">{departures.length}</Text></HStack>
            <HStack hAlign="between"><Text color="secondary">Stays in progress</Text><Text weight="semibold">{staying.length}</Text></HStack>
            <Heading level={3}>Arrivals</Heading>
            <List>
              {arrivals.map((booking) => (
                <ListItem key={booking.id} label={booking.guest} description={`${booking.eta || "—"} · ${booking.platform} · ${booking.room}`} href={`/bookings?ref=${booking.id}`} />
              ))}
            </List>
            {arrivals.length === 0 ? <Text color="secondary">No arrivals.</Text> : null}
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}
