"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { hotel } from "@/lib/domain/engine";
import { formatDay, money, monthName } from "@/lib/domain/format";
import { cashCsv, cashWindow } from "@/lib/domain/reports";
import { dstr } from "@/lib/domain/seed";
import type { Payment } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

type Column<T> = {
  key: string;
  header: string;
  renderCell?: (row: T) => React.ReactNode;
};

export function CashPage() {
  const data = useHotel();
  const [offset, setOffset] = useState("0");
  const [filter, setFilter] = useState("All");
  const [report, setReport] = useState(false);
  if (!data.ready) return <p className="text-muted-foreground">Loading cash flow…</p>;
  if (data.role === "Front Desk") {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">Cash flow</h1>
        <Card>
          <CardContent className="flex flex-col gap-2 pt-5">
            <p>Cash flow is limited to the Manager and Finance roles.</p>
            <p className="text-muted-foreground">In production this is enforced by database rules, not only by hiding the screen.</p>
          </CardContent>
        </Card>
      </div>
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
  const columns: Column<Payment>[] = [
    { key: "date", header: "Date", renderCell: (row) => formatDay(dstr(row.paid_at || row.due_at || row.created_at)) },
    { key: "id", header: "Payment" },
    {
      key: "booking_id",
      header: "Booking",
      renderCell: (row) => (
        <Link href={`/bookings?ref=${row.booking_id}`} className="text-primary underline-offset-4 hover:underline">
          {row.booking_id}
        </Link>
      ),
    },
    { key: "platform", header: "Platform" },
    { key: "method", header: "Method" },
    { key: "amount", header: "Amount", renderCell: (row) => money(row.amount) },
    { key: "status", header: "Status", renderCell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "action",
      header: "Action",
      renderCell: (row) =>
        row.status === "pending" ? (
          data.role === "Finance" ? (
            <Button size="sm" variant="secondary" onClick={() => hotel().markReceived(row.id)}>
              Mark received
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">Finance confirms</span>
          )
        ) : null,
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
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Cash flow · {label}</h1>
      <Field className="max-w-xs">
        <FieldLabel>Month</FieldLabel>
        <Select
          value={offset}
          onValueChange={(value) => {
            setOffset(value || "0");
            setReport(false);
          }}
        >
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">This month</SelectItem>
            <SelectItem value="1">Last month</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]">
        <Metric label="Cash received" value={money(window.inflow)} />
        <Metric label="Refunds" value={money(window.refunds)} />
        <Metric label="Net inflow" value={money(window.inflow - window.refunds)} />
        <Metric label="Expected" value={money(window.expected)} />
      </div>
      <Field className="max-w-xs">
        <FieldLabel>Transactions</FieldLabel>
        <Select value={filter} onValueChange={(value) => setFilter(value || "All")}>
          <SelectTrigger size="sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["All", "Received", "Pending", "Refunded"].map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <DataTable data={transactions} columns={columns} idKey="id" />
      {transactions.length === 0 ? <p className="text-muted-foreground">No transactions.</p> : null}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Monthly report</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Button variant="secondary" onClick={() => setReport(true)}>
            Generate report for {label}
          </Button>
          {report ? (
            <div className="flex flex-col gap-3">
              <p>
                Received {money(window.inflow)}. Refunds {money(window.refunds)}. Net {money(window.inflow - window.refunds)}. Still expected{" "}
                {money(window.expected)}.
              </p>
              <pre className="overflow-x-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">{cashCsv(data.payments, cursor.getFullYear(), cursor.getMonth()).csv}</pre>
              <Button variant="secondary" onClick={download}>
                Download CSV
              </Button>
              <p className="text-xs text-muted-foreground">Received money is counted only when marked received. Booking value is not cash.</p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1 pt-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-xl font-semibold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  );
}

function DataTable<T extends Record<string, unknown>>({ data, columns, idKey }: { data: T[]; columns: Column<T>[]; idKey: keyof T }) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((col) => (
              <TableHead key={col.key}>{col.header}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row) => (
            <TableRow key={String(row[idKey])} className="hover:bg-muted/50">
              {columns.map((col) => (
                <TableCell key={col.key} className="text-sm">
                  {col.renderCell ? col.renderCell(row) : String(row[col.key as keyof T] ?? "")}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}