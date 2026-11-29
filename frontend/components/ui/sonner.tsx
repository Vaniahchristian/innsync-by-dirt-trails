"use client";

import { Toaster as Sonner, toast } from "sonner";

function Toaster() {
  return <Sonner richColors closeButton position="top-right" />;
}

export { Toaster, toast };
