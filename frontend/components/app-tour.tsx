"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NAV } from "@/lib/domain/constants";

const descriptions: Record<(typeof NAV)[number]["href"], string> = {
  "/": "Your daily overview brings reservations, messages, room availability, and email highlights together in one place.",
  "/bookings": "Review reservations, check stay details, and update the status of a booking from the front desk.",
  "/messages": "See guest inquiries and urgent conversations from your connected channels, then keep track of what needs a reply.",
  "/email": "Switch between connected inboxes, read messages in pages of ten, and review AI highlights for inquiries and bookings.",
  "/rooms": "Check room types, units, and availability before accepting a reservation or creating a walk-in stay.",
  "/calendar": "See reservations and availability by date so your team can plan upcoming stays.",
  "/guests": "Find guest records and see the stays associated with each person.",
  "/cash": "Track payments and expected amounts. Booking value and money received are shown separately.",
  "/integrations": "Connect supported Repull channels and email accounts, and check whether each connection is working.",
  "/reports": "Review booking sources and key operating figures for the selected time period.",
  "/webhooks": "Set up the API and webhooks used to exchange reservation and availability events with other systems.",
  "/settings": "Manage the workspace preferences and operational configuration for your team.",
};

const steps = [
  { title: "Welcome to InnSync", description: "This short tour shows where to find the tools your team uses each day. Use Next and Back to move through the workspace; you can end the tour at any time.", href: null, target: "[data-tour-brand]" },
  ...NAV.map((item) => ({ title: item.label, description: descriptions[item.href], href: item.href, target: "main h1" })),
  { title: "InnSync assistant", description: "Ask questions about the records loaded across the app. The assistant can summarize what needs attention without changing any records.", href: "/", target: "[data-tour-assistant]" },
  { title: "Email alerts", description: "Check this bell for saved email highlights and jump straight to the message that needs attention.", href: "/", target: "[data-tour-alerts]" },
] as const;

type Spotlight = { top: number; left: number; width: number; height: number };

function visibleTarget(selector: string) {
  return [...document.querySelectorAll<HTMLElement>(selector)].find((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== "hidden";
  });
}

export function AppTour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [spotlight, setSpotlight] = useState<Spotlight | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setStep(0);
    requestAnimationFrame(() => closeButton.current?.focus());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const current = steps[step];
    if (current.href && pathname !== current.href) {
      setSpotlight(null);
      router.push(current.href);
      return;
    }

    let scrolled = false;
    const update = () => {
      const target = visibleTarget(current.target);
      if (!target) {
        setSpotlight(null);
        return;
      }
      if (!scrolled) {
        target.scrollIntoView({ block: "start", behavior: "smooth" });
        scrolled = true;
      }
      const rect = target.getBoundingClientRect();
      const next = { top: rect.top - 8, left: rect.left - 8, width: rect.width + 16, height: rect.height + 16 };
      setSpotlight((previous) => previous && Object.keys(next).every((key) => previous[key as keyof Spotlight] === next[key as keyof Spotlight]) ? previous : next);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, pathname, router, step]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowRight" && step < steps.length - 1) {
        event.preventDefault();
        setStep(step + 1);
      } else if (event.key === "ArrowLeft" && step > 0) {
        event.preventDefault();
        setStep(step - 1);
      } else if (event.key === "Tab") {
        const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-tour-dialog] button:not([disabled])")];
        if (!buttons.length) return;
        if (event.shiftKey && document.activeElement === buttons[0]) {
          event.preventDefault();
          buttons[buttons.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
          event.preventDefault();
          buttons[0].focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, step]);

  useEffect(() => {
    if (open) return;
    returnFocus.current?.focus();
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  const current = steps[step];
  return createPortal(<>
    <div className={`fixed inset-0 z-50 cursor-default ${spotlight ? "bg-transparent" : "bg-slate-950/60"}`} aria-hidden="true" />
    {spotlight ? <div aria-hidden="true" className="pointer-events-none fixed z-[51] rounded-lg border-2 border-primary shadow-[0_0_0_4px_rgba(255,255,255,0.65),0_0_0_9999px_rgba(2,6,23,0.62)] transition-all duration-200" style={spotlight} /> : null}
    <div data-tour-dialog role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description" className="fixed inset-x-4 bottom-4 z-[52] mx-auto max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:mx-0 sm:w-[390px]">
      <div className="h-1 bg-primary/15"><div className="h-full bg-primary transition-all duration-300" style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Explore InnSync · {step + 1} of {steps.length}</span>
          <Button ref={closeButton} variant="ghost" size="icon" className="-mr-2 size-8" aria-label="Close tour" onClick={onClose}><X className="size-4" /></Button>
        </div>
        <div className="space-y-2">
          <h2 id="tour-title" className="text-xl font-semibold tracking-tight">{current.title}</h2>
          <p id="tour-description" className="text-sm leading-6 text-muted-foreground">{current.description}</p>
        </div>
        <div className="flex items-center justify-between gap-3 pt-1">
          <Button variant="ghost" size="sm" onClick={onClose}>End tour</Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setStep(step - 1)} disabled={step === 0}><ArrowLeft className="size-4" /> Back</Button>
            <Button size="sm" onClick={() => step === steps.length - 1 ? onClose() : setStep(step + 1)}>{step === steps.length - 1 ? "Finish" : "Next"}{step < steps.length - 1 ? <ArrowRight className="size-4" /> : null}</Button>
          </div>
        </div>
      </div>
    </div>
  </>, document.body);
}
