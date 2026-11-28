export function money(amount: number) {
  return "UGX " + Number(amount).toLocaleString("en-US");
}

export function formatDay(isoDate: string) {
  return new Date(isoDate + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export function ago(iso: string) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return minutes + "m ago";
  if (minutes < 1440) return Math.round(minutes / 60) + "h ago";
  return Math.round(minutes / 1440) + "d ago";
}

export function statusClass(status: string) {
  if (status === "Confirmed" || status === "delivered" || status === "received" || status === "done") return "sC";
  if (status === "Pending" || status === "pending" || status === "retrying" || status === "expected") return "sP";
  if (status === "Cancelled" || status === "failed" || status === "refunded") return "sX";
  return "sI";
}

export function greeting(date: Date) {
  const hour = date.getHours();
  if (hour < 12) return { icon: "☀", text: "Good morning" };
  if (hour < 17) return { icon: "☀", text: "Good afternoon" };
  return { icon: "☾", text: "Good evening" };
}

export function formatNow(date: Date) {
  return (
    date.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) +
    " · " +
    date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
  );
}

export function monthName(date: Date) {
  return date.toLocaleString("en-GB", { month: "long", year: "numeric" });
}

export function rid() {
  return Math.random().toString(36).slice(2, 10);
}

export function secret() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return "whsec_" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function nightsBetween(checkIn: string, checkOut: string) {
  const [y1, m1, d1] = checkIn.split("-").map(Number);
  const [y2, m2, d2] = checkOut.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function sumAmounts(rows: { amount: number }[]) {
  return rows.reduce((total, row) => total + Number(row.amount), 0);
}
