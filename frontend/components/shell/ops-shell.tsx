"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { NAV } from "@/lib/domain/constants";

const SECTIONS = [
  { title: "Overview", routes: ["/"] as const },
  { title: "Daily operations", routes: ["/bookings", "/messages", "/email", "/rooms", "/calendar", "/guests", "/cash"] as const },
  { title: "Platform", routes: ["/integrations", "/reports", "/webhooks", "/settings"] as const },
];

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="space-y-6">
      {SECTIONS.map((section) => (
        <div key={section.title} className="space-y-1">
          <div className="px-3 text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {section.title}
          </div>
          <div className="space-y-0.5">
            {NAV.filter((item) => (section.routes as readonly string[]).includes(item.href)).map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "block rounded-md px-3 py-2 text-sm transition-colors",
                    active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(circle_at_top_left,oklch(0.96_0.02_155),transparent_40%),linear-gradient(180deg,oklch(0.985_0.004_95),oklch(0.97_0.008_95))] dark:bg-[radial-gradient(circle_at_top_left,oklch(0.28_0.04_155),transparent_35%),linear-gradient(180deg,oklch(0.18_0.015_155),oklch(0.16_0.01_155))]">
      <div className="mx-auto flex min-h-[100dvh] max-w-[1400px]">
        <aside className="sticky top-0 hidden h-[100dvh] w-64 shrink-0 border-r border-border/80 bg-card/70 p-4 backdrop-blur lg:block">
          <Link href="/" className="mb-8 block px-3 text-lg font-semibold tracking-tight">
            InnSync
          </Link>
          <NavLinks pathname={pathname} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border/70 bg-background/80 px-4 py-3 backdrop-blur lg:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Open navigation">
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[18rem] p-4">
                <SheetHeader className="mb-4 p-0">
                  <SheetTitle>InnSync</SheetTitle>
                </SheetHeader>
                <NavLinks pathname={pathname} />
              </SheetContent>
            </Sheet>
            <div className="text-sm font-semibold tracking-tight">InnSync</div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
