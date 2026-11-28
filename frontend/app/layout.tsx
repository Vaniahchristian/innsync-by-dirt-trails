import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "@/astryx-themes";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "InnSync by Dirt Trails", template: "%s · InnSync" },
  description: "Every booking. One dashboard.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
