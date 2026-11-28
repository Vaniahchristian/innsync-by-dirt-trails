import { Badge } from "@astryxdesign/core/Badge";

const VARIANT = {
  Confirmed: "success",
  "Checked In": "info",
  "Checked Out": "neutral",
  Cancelled: "error",
  Pending: "warning",
  received: "success",
  pending: "warning",
  refunded: "error",
  delivered: "success",
  retrying: "warning",
  failed: "error",
  Connected: "success",
  "Email connected": "info",
  "Not connected": "neutral",
  normalized: "success",
  duplicate: "warning",
  done: "success",
  open: "warning",
  resolved: "success",
} as const;

export function StatusBadge({ status }: { status: string }) {
  const variant = VARIANT[status as keyof typeof VARIANT] ?? "neutral";
  return <Badge label={status === "pending" ? "expected" : status} variant={variant} />;
}
