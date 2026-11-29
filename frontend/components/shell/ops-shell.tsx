"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Compass, LogOut, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppTour } from "@/components/app-tour";
import { AssistantPanel } from "@/components/assistant-panel";
import { EmailAlertBell, EmailNavBadge } from "@/components/email-alert-bell";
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
    <nav data-tour-nav className="space-y-6">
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
                    "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.href === "/email" ? (
                    <EmailNavBadge className={active ? "bg-primary-foreground text-primary" : undefined} />
                  ) : null}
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
  const [tourOpen, setTourOpen] = useState(false);
  async function signOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    window.location.assign("/sign-in");
  }

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="mx-auto flex min-h-[100dvh] max-w-[1400px]">
        <aside className="sticky top-0 hidden h-[100dvh] w-64 shrink-0 flex-col border-r border-border bg-muted/50 p-4 lg:flex">
          <Link href="/" data-tour-brand className="mb-6 shrink-0 px-3 text-lg font-semibold tracking-tight">
            InnSync
          </Link>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
            <NavLinks pathname={pathname} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background px-4 py-3 lg:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Open navigation" data-tour-nav-trigger>
                  <Menu />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="flex w-[18rem] flex-col bg-background p-4">
                <SheetHeader className="mb-4 shrink-0 p-0">
                  <SheetTitle>InnSync</SheetTitle>
                </SheetHeader>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <NavLinks pathname={pathname} />
                </div>
              </SheetContent>
            </Sheet>
            <div data-tour-brand className="text-sm font-semibold tracking-tight">InnSync</div>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="ghost" size="icon" aria-label="Take a tour" title="Take a tour" onClick={() => setTourOpen(true)}><Compass className="size-4" /></Button>
              <span className="inline-flex" data-tour-alerts><EmailAlertBell /></span>
              <span className="inline-flex" data-tour-assistant><AssistantPanel /></span>
              <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => void signOut()}>
                <LogOut className="size-4" />
              </Button>
            </div>
          </header>

          <div className="hidden items-center justify-end gap-2 border-b border-border bg-background px-8 py-3 lg:flex">
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => setTourOpen(true)}><Compass className="size-4" /> Take a tour</Button>
            <span className="inline-flex" data-tour-alerts><EmailAlertBell /></span>
            <span className="inline-flex" data-tour-assistant><AssistantPanel /></span>
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => void signOut()}>
              <LogOut className="size-4" /> Sign out
            </Button>
          </div>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
      <AppTour open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
