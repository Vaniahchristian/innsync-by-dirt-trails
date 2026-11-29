import { Suspense } from "react";
import { Text } from "@astryxdesign/core/Text";
import { EmailPage } from "@/features/email/email-page";

export const metadata = { title: "Email" };

export default function Page() {
  return (
    <Suspense fallback={<Text color="secondary">Loading email…</Text>}>
      <EmailPage />
    </Suspense>
  );
}
