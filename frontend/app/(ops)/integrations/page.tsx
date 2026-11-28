import { Suspense } from "react";
import { Text } from "@astryxdesign/core/Text";
import { IntegrationsPage } from "@/features/integrations/integrations-page";

export const metadata = { title: "Accounts" };

export default function Page() {
  return (
    <Suspense fallback={<Text color="secondary">Loading accounts…</Text>}>
      <IntegrationsPage />
    </Suspense>
  );
}
