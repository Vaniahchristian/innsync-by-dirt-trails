import { Suspense } from "react";
import { Text } from "@astryxdesign/core/Text";
import { BookingsPage } from "@/features/bookings/bookings-page";

export const metadata = { title: "Reservations" };

export default function Page() {
  return (
    <Suspense fallback={<Text color="secondary">Loading reservations…</Text>}>
      <BookingsPage />
    </Suspense>
  );
}
