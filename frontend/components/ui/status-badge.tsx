import { Badge } from "@/components/ui/badge";

const VARIANT = {
  Confirmed: "success",
  "Checked In": "info",
  "Checked Out": "secondary",
  Cancelled: "destructive",
  Pending: "warning",
  received: "success",
  pending: "warning",
  refunded: "destructive",
  delivered: "success",
  retrying: "warning",
  failed: "destructive",
  Connected: "success",
  "Email connected": "info",
  "Not connected": "secondary",
  normalized: "success",
  duplicate: "warning",
  done: "success",
  open: "warning",
  resolved: "success",
} as const;

export function StatusBadge({ status }: { status: string }) {
  const variant = VARIANT[status as keyof typeof VARIANT] ?? "secondary";
  return <Badge variant={variant}>{status === "pending" ? "expected" : status}</Badge>;
}
