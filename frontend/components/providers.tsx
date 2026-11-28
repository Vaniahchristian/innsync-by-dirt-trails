"use client";

import { useEffect } from "react";
import NextLink from "next/link";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import { useToast } from "@astryxdesign/core/Toast";
import { hotel } from "@/lib/domain/engine";
import { useHotel } from "@/lib/store/use-hotel";
import { defaultThemeSlug, themes } from "@/astryx-themes";

export function Providers({ children }: { children: React.ReactNode }) {
  const data = useHotel();
  const showToast = useToast();
  const mode = data.theme === "auto" ? "system" : data.theme;

  useEffect(() => {
    hotel().start();
  }, []);

  useEffect(() => {
    if (!data.toast) return;
    showToast({ body: data.toast, uniqueID: data.toast });
  }, [data.toast, showToast]);

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <LinkProvider component={NextLink}>{children}</LinkProvider>
    </Theme>
  );
}
