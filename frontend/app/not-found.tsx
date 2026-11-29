import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col justify-center gap-3 px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-sm text-muted-foreground">That address is not part of InnSync.</p>
      <Button asChild className="w-fit">
        <Link href="/">Back to the dashboard</Link>
      </Button>
    </div>
  );
}
