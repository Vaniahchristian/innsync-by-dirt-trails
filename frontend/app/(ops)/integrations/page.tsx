import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { IntegrationsPage } from "@/features/integrations/integrations-page";

export const metadata = { title: "Accounts" };

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-full max-w-xl" />
          <Skeleton className="h-48 w-full" />
        </div>
      }
    >
      <IntegrationsPage />
    </Suspense>
  );
}