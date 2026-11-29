"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type TourStep = {
  title: string;
  description: string;
  href: string | null;
  targets: string[];
};

/** Front-desk workflow tour: daily ops first, then channels, then helpers. */
const steps: TourStep[] = [
  {
    title: "Welcome to InnSync",
    description:
      "InnSync keeps bookings, messages, rooms, and channel sync in one workspace so the front desk can clear the day without hopping between OTAs. Use Next and Back anytime — End tour closes it.",
    href: null,
    targets: ["[data-tour-brand]"],
  },
  {
    title: "Find your way",
    description:
      "The left menu is grouped into Overview, Daily operations, and Platform. Guests, cash flow, reports, webhooks, and settings live here too when you need them.",
    href: "/",
    targets: ["[data-tour-nav]", "[data-tour-nav-trigger]"],
  },
  {
    title: "Operations overview",
    description:
      "Start here each shift: today’s bookings, open messages, room occupancy, and booking value. Filter by platform when you need a single channel view.",
    href: "/",
    targets: ["[data-tour-dashboard]"],
  },
  {
    title: "Email alerts on the dashboard",
    description:
      "Flagged booking and inquiry emails surface here. Filter by type, refresh after new mail, or Summarise with AI — then open any alert to jump straight into the message.",
    href: "/",
    targets: ["[data-tour-email-alerts]"],
  },
  {
    title: "Reservations",
    description:
      "Review stays from every channel, filter by status or platform, and update a booking from the desk. Use Walk-in booking when a guest arrives without an OTA reservation.",
    href: "/bookings",
    targets: ["[data-tour-bookings]"],
  },
  {
    title: "Email inbox & AI replies",
    description:
      "Connect Gmail (Sign in with Google) or any IMAP inbox. InnSync auto-flags bookings and inquiries. Open a message, press Generate draft, edit if needed, then Approve & send — nothing goes out without staff approval.",
    href: "/email",
    targets: ["[data-tour-email]"],
  },
  {
    title: "Calendar",
    description:
      "Month view shows arrivals, departures, and in-house stays. Move between months, pick a day, and open the stay details your team needs for the floor.",
    href: "/calendar",
    targets: ["[data-tour-calendar]"],
  },
  {
    title: "Accounts & inventory sync",
    description:
      "Connect Booking.com, Expedia, and other Repull channels, plus the inboxes that receive reservation mail. InnSync’s room list is the truth — Resync pushes availability out so channels don’t overbook or under-sell.",
    href: "/integrations",
    targets: ["[data-tour-integrations]"],
  },
  {
    title: "Alert bell",
    description:
      "The bell shows a quick glimpse of flagged emails. Opening it clears the unread count so you know what’s already been reviewed.",
    href: "/",
    targets: ["[data-tour-alerts]"],
  },
  {
    title: "Ask InnSync",
    description:
      "Ask about bookings, messages, rooms, payments, or email highlights using the records loaded in this workspace. The assistant only reads — it never changes data or sends mail for you.",
    href: "/",
    targets: ["[data-tour-assistant]"],
  },
];

type Spotlight = { top: number; left: number; width: number; height: number };

function visibleTarget(selectors: string[]) {
  for (const selector of selectors) {
    const match = [...document.querySelectorAll<HTMLElement>(selector)].find((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(element).visibility !== "hidden";
    });
    if (match) return match;
  }
  return null;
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
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const update = () => {
      if (cancelled) return;
      const target = visibleTarget(current.targets);
      if (!target) {
        setSpotlight(null);
        if (attempts < 50) {
          attempts += 1;
          timer = setTimeout(update, 120);
        }
        return;
      }
      if (!scrolled) {
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        scrolled = true;
      }
      const rect = target.getBoundingClientRect();
      const next = {
        top: Math.max(8, rect.top - 8),
        left: Math.max(8, rect.left - 8),
        width: Math.min(rect.width + 16, window.innerWidth - 16),
        height: Math.min(rect.height + 16, window.innerHeight - 16),
      };
      setSpotlight((previous) =>
        previous &&
        previous.top === next.top &&
        previous.left === next.left &&
        previous.width === next.width &&
        previous.height === next.height
          ? previous
          : next,
      );
    };

    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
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
  const last = step === steps.length - 1;

  return createPortal(
    <>
      <div className={`fixed inset-0 z-50 cursor-default ${spotlight ? "bg-transparent" : "bg-slate-950/60"}`} aria-hidden="true" />
      {spotlight ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[51] rounded-lg border-2 border-primary shadow-[0_0_0_4px_rgba(255,255,255,0.65),0_0_0_9999px_rgba(2,6,23,0.62)] transition-all duration-200"
          style={spotlight}
        />
      ) : null}
      <div
        data-tour-dialog
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-description"
        className="fixed inset-x-4 bottom-4 z-[52] mx-auto max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:mx-0 sm:w-[390px]"
      >
        <div className="h-1 bg-primary/15">
          <div className="h-full bg-primary transition-all duration-300" style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Explore InnSync · {step + 1} of {steps.length}
            </span>
            <Button ref={closeButton} variant="ghost" size="icon" className="-mr-2 size-8" aria-label="Close tour" onClick={onClose}>
              <X className="size-4" />
            </Button>
          </div>
          <div className="space-y-2">
            <h2 id="tour-title" className="text-xl font-semibold tracking-tight">
              {current.title}
            </h2>
            <p id="tour-description" className="text-sm leading-6 text-muted-foreground">
              {current.description}
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <Button variant="ghost" size="sm" onClick={onClose}>
              End tour
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setStep(step - 1)} disabled={step === 0}>
                <ArrowLeft className="size-4" /> Back
              </Button>
              <Button size="sm" onClick={() => (last ? onClose() : setStep(step + 1))}>
                {last ? "Finish" : "Next"}
                {!last ? <ArrowRight className="size-4" /> : null}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
