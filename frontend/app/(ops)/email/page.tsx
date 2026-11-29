import { Suspense } from "react";
import { EmailPage } from "@/features/email/email-page";

export const metadata = { title: "Email" };

export default function Page() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading email…</p>}>
      <EmailPage />
    </Suspense>
  );
}
