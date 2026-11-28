"use client";

import { useState } from "react";
import NextLink from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { StatusBadge } from "@/components/ui/status-badge";
import { hotel } from "@/lib/domain/engine";
import { formatDay, money, monthName } from "@/lib/domain/format";
import { cashCsv, cashWindow } from "@/lib/domain/reports";
import { dstr } from "@/lib/domain/seed";
import type { Payment } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

export function CashPage() {
  const data = useHotel();
  const [offset, setOffset] = useState("0");
  const [filter, setFilter] = useState("All");
  const [report, setReport] = useState(false);
  if (!data.ready) return <Text color="secondary">Loading cash flow…</Text>;
  if (data.role === "Front Desk") {
    return (
      <VStack gap={3}>
        <Heading level={1}>Cash flow</Heading>
        <Card>
          <VStack gap={2}>
            <Text>Cash flow is limited to the Manager and Finance roles.</Text>
            <Text color="secondary">In production this is enforced by database rules, not only by hiding the screen. Switch role in the sidebar or in Settings.</Text>
            <Link as={NextLink} href="/settings">Open settings</Link>
          </VStack>
        </Card>
      </VStack>
    );
  }

  const now = new Date();
  const monthsBack = Number(offset);
  const cursor = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  const window = cashWindow(data.payments, cursor.getFullYear(), cursor.getMonth());
  const label = monthName(cursor);
  const transactions = [...window.received, ...window.refunded, ...window.pending]
    .filter((payment) => filter === "All" || payment.status === filter.toLowerCase())
    .sort((a, b) => +new Date(b.paid_at || b.due_at || 0) - +new Date(a.paid_at || a.due_at || 0))
    .slice(0, 25);
  const columns: TableColumn<Payment>[] = [
    { key: "date", header: "Date", renderCell: (row) => formatDay(dstr(row.paid_at || row.due_at || row.created_at)) },
    { key: "id", header: "Payment" },
    { key: "booking_id", header: "Booking", renderCell: (row) => <Link as={NextLink} href={`/bookings?ref=${row.booking_id}`}>{row.booking_id}</Link> },
    { key: "platform", header: "Platform" },
    { key: "method", header: "Method" },
    { key: "amount", header: "Amount", renderCell: (row) => money(row.amount) },
    { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "action",
      header: "Action",
      renderCell: (row) => row.status === "pending" ? (data.role === "Finance" ? <Button label="Mark received" size="sm" variant="secondary" onClick={() => hotel().markReceived(row.id)} /> : <Text type="supporting" color="secondary">Finance confirms</Text>) : null,
    },
  ];

  function download() {
    const file = cashCsv(data.payments, cursor.getFullYear(), cursor.getMonth());
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file.csv], { type: "text/csv" }));
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    hotel().notify("If nothing downloaded, copy the report text instead.");
  }

  return (
    <VStack gap={4}>
      <Heading level={1}>Cash flow · {label}</Heading>
      <SegmentedControl label="Month" value={offset} onChange={(value) => { setOffset(value); setReport(false); }} size="sm">
        <SegmentedControlItem value="0" label="This month" />
        <SegmentedControlItem value="1" label="Last month" />
      </SegmentedControl>
      <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={4}>
        <Metric label="Cash received" value={money(window.inflow)} />
        <Metric label="Refunds" value={money(window.refunds)} />
        <Metric label="Net inflow" value={money(window.inflow - window.refunds)} />
        <Metric label="Expected" value={money(window.expected)} />
      </Grid>
      <SegmentedControl label="Transactions" value={filter} onChange={setFilter} size="sm">
        {["All", "Received", "Pending", "Refunded"].map((item) => <SegmentedControlItem key={item} value={item} label={item} />)}
      </SegmentedControl>
      <Table data={transactions} columns={columns} idKey="id" density="compact" hasHover />
      {transactions.length === 0 ? <Text color="secondary">No transactions.</Text> : null}
      <Card>
        <VStack gap={3}>
          <Heading level={2}>Monthly report</Heading>
          <Button label={`Generate report for ${label}`} variant="secondary" onClick={() => setReport(true)} />
          {report ? (
            <VStack gap={2}>
              <Text>Received {money(window.inflow)}. Refunds {money(window.refunds)}. Net {money(window.inflow - window.refunds)}. Still expected {money(window.expected)}.</Text>
              <Text type="code">{cashCsv(data.payments, cursor.getFullYear(), cursor.getMonth()).csv}</Text>
              <HStack gap={2} wrap="wrap">
                <Button label="Download CSV" variant="secondary" onClick={download} />
                <Button label="Post summary to finance chat" variant="secondary" onClick={() => hotel().postCashSummary(`Monthly cash report for ${label}: received ${money(window.inflow)}, refunds ${money(window.refunds)}, net ${money(window.inflow - window.refunds)}, ${money(window.expected)} still expected.`)} />
              </HStack>
              <Text type="supporting" color="secondary">Received money is counted only when marked received. Booking value is not cash.</Text>
            </VStack>
          ) : null}
        </VStack>
      </Card>
    </VStack>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <VStack gap={1}>
        <Text color="secondary">{label}</Text>
        <Heading level={3}>{value}</Heading>
      </VStack>
    </Card>
  );
}
