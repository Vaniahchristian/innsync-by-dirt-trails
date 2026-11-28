"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Badge } from "@astryxdesign/core/Badge";
import { MobileNav } from "@astryxdesign/core/MobileNav";
import { SideNav, SideNavHeading, SideNavItem } from "@astryxdesign/core/SideNav";
import { NAV } from "@/lib/domain/constants";
import { channelsFor } from "@/lib/domain/engine";
import { useHotel } from "@/lib/store/use-hotel";

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const data = useHotel();
  const unread = channelsFor(data.role).reduce((sum, channel) => {
    return sum + data.chat.filter((message) => message.channel === channel.id && message.role !== data.role && +new Date(message.created_at) > (data.lastRead[channel.id] || 0)).length;
  }, 0);

  const links = () => NAV.map((item) => {
    const selected = "exact" in item && item.exact ? pathname === item.href : pathname === item.href;
    return (
      <SideNavItem
        key={item.href}
        as={NextLink}
        href={item.href}
        label={item.label}
        isSelected={selected}
        endContent={item.href === "/chat" && unread > 0 ? <Badge label={String(unread)} variant="error" /> : undefined}
      />
    );
  });
  const heading = () => <SideNavHeading heading="InnSync" subheading="Demo Hotel" headingHref="/" />;

  return (
    <AppShell
      height="fill"
      variant="elevated"
      contentPadding={4}
      sideNav={<SideNav collapsible header={heading()}>{links()}</SideNav>}
      mobileNav={{
        content: (
          <MobileNav side="start" label="InnSync" header={heading()}>
            {links()}
          </MobileNav>
        ),
      }}
    >
      {children}
    </AppShell>
  );
}
