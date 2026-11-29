"use client";

import { useEffect } from "react";
import { toast, Toaster } from "@/components/ui/sonner";
import { hotel } from "@/lib/domain/engine";
import { useHotel } from "@/lib/store/use-hotel";

export function Providers({ children }: { children: React.ReactNode }) {
  const data = useHotel();

  useEffect(() => {
    hotel().start();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (data.theme === "dark") root.classList.add("dark");
    else if (data.theme === "light") root.classList.remove("dark");
    else root.classList.toggle("dark", window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, [data.theme]);

  useEffect(() => {
    if (!data.toast) return;
    toast(data.toast);
  }, [data.toast]);

  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
