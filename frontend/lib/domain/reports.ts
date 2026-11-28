import { dstr } from "./seed";
import type { Booking, Payment } from "./types";
import { sumAmounts } from "./format";

export function cashWindow(payments: Payment[], year: number, monthIndex: number) {
  const start = +new Date(year, monthIndex, 1);
  const end = +new Date(year, monthIndex + 1, 1);
  const inWindow = (paidAt: string | null) => {
    const time = paidAt ? +new Date(paidAt) : NaN;
    return time >= start && time < end;
  };
  const received = payments.filter((payment) => payment.status === "received" && inWindow(payment.paid_at));
  const refunded = payments.filter((payment) => payment.status === "refunded" && inWindow(payment.paid_at));
  const pending = payments.filter((payment) => payment.status === "pending");
  return {
    start,
    end,
    received,
    refunded,
    pending,
    inflow: sumAmounts(received),
    refunds: sumAmounts(refunded),
    expected: sumAmounts(pending),
  };
}

export function groupAmounts(rows: Payment[], key: "method" | "platform") {
  const totals: Record<string, number> = {};
  for (const row of rows) totals[row[key]] = (totals[row[key]] || 0) + Number(row.amount);
  return Object.entries(totals).sort((a, b) => b[1] - a[1]);
}

export function cashCsv(payments: Payment[], year: number, monthIndex: number) {
  const window = cashWindow(payments, year, monthIndex);
  const quote = (value: unknown) => '"' + String(value).replace(/"/g, '""') + '"';
  const label = new Date(window.start).toLocaleString("en-GB", { month: "long", year: "numeric" });
  const rows: (string | number)[][] = [
    ["InnSync monthly cash report", label],
    ["Cash received (UGX)", window.inflow],
    ["Refunds (UGX)", window.refunds],
    ["Net inflow (UGX)", window.inflow - window.refunds],
    ["Expected, not yet received (UGX)", window.expected],
    [],
    ["Date", "Payment", "Booking", "Platform", "Method", "Status", "Amount (UGX)"],
  ];
  [...window.received, ...window.refunded]
    .sort((a, b) => +new Date(a.paid_at || 0) - +new Date(b.paid_at || 0))
    .forEach((payment) => {
      rows.push([dstr(payment.paid_at || payment.created_at), payment.id, payment.booking_id, payment.platform, payment.method, payment.status, payment.amount]);
    });
  return {
    filename: "innsync-cash-report-" + dstr(window.start).slice(0, 7) + ".csv",
    csv: rows.map((row) => row.map(quote).join(",")).join("\n"),
    window,
  };
}

export function sourceReport(bookings: Booking[], platforms: string[], days: number) {
  const since = Date.now() - days * 86400000;
  const rows = bookings.filter((booking) => +new Date(booking.created_at) >= since);
  const active = rows.filter((booking) => booking.status !== "Cancelled");
  const byPlatform = Object.fromEntries(platforms.map((platform) => [platform, rows.filter((booking) => booking.platform === platform).length]));
  const gross = sumAmounts(active);
  const paid = sumAmounts(active.filter((booking) => booking.payment === "Paid"));
  return { rows, byPlatform, gross, paid, cancelled: rows.filter((booking) => booking.status === "Cancelled").length };
}
