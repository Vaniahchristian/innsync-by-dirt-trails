"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "@astryxdesign/core/AppShell";
import { MobileNav } from "@astryxdesign/core/MobileNav";
import { SideNav, SideNavHeading, SideNavItem } from "@astryxdesign/core/SideNav";
import { NAV } from "@/lib/domain/constants";

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const links = () => NAV.map((item) => {
    const selected = "exact" in item && item.exact ? pathname === item.href : pathname === item.href;
    return (
      <SideNavItem
        key={item.href}
        as={NextLink}
        href={item.href}
        label={item.label}
        isSelected={selected}
      />
    );
  });
  const heading = () => <SideNavHeading heading="InnSync" headingHref="/" />;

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
