"use client";

import { useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { money } from "@/lib/domain/format";
import { sourceReport } from "@/lib/domain/reports";
import { PLATFORMS } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

export function ReportsPage() {
  const data = useHotel();
  const [days, setDays] = useState("7");
  if (!data.ready) return <Text color="secondary">Loading reports…</Text>;
  const report = sourceReport(data.bookings, [...PLATFORMS], Number(days));
  const peak = Math.max(1, ...Object.values(report.byPlatform));
  const urgent = data.messages.filter((message) => message.kind === "u" && message.status === "open").length;

  return (
    <VStack gap={4}>
      <Heading level={1}>Reports</Heading>
      <SegmentedControl label="Range" value={days} onChange={setDays} size="sm">
        <SegmentedControlItem value="7" label="Last 7 days" />
        <SegmentedControlItem value="30" label="Last 30 days" />
      </SegmentedControl>
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Reservations by source</Heading>
            {PLATFORMS.map((name) => (
              <ProgressBar key={name} label={name} value={report.byPlatform[name] || 0} max={peak} hasValueLabel formatValueLabel={(value) => String(value)} />
            ))}
          </VStack>
        </Card>
        <Card>
          <VStack gap={2}>
            <Heading level={2}>Key metrics</Heading>
            <Fact label="Reservations received" value={String(report.rows.length)} />
            <Fact label="Cancellation rate" value={`${report.rows.length ? Math.round((report.cancelled / report.rows.length) * 100) : 0}%`} />
            <Fact label="Gross booking value" value={money(report.gross)} />
            <Fact label="Marked as paid" value={money(report.paid)} />
            <Fact label="Not yet paid" value={money(report.gross - report.paid)} />
            <Fact label="Open urgent messages" value={String(urgent)} />
            <Text type="supporting" color="secondary">Booking value is not revenue received. Actual revenue needs real payment and payout data.</Text>
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <HStack hAlign="between">
      <Text color="secondary">{label}</Text>
      <Text weight="semibold">{value}</Text>
    </HStack>
  );
}
