import { Suspense } from "react";
import { BookingsPage } from "@/features/bookings/bookings-page";

export const metadata = { title: "Reservations" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading reservations…</p>}>
      <BookingsPage />
    </Suspense>
  );
}
