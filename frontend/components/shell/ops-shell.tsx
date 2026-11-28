"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { SideNav, SideNavHeading, SideNavItem } from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/Layout";
import { NAV, STAFF } from "@/lib/domain/constants";
import { channelsFor, hotel } from "@/lib/domain/engine";
import { ROLES, type Role } from "@/lib/domain/types";
import { Selector } from "@astryxdesign/core/Selector";
import { useHotel } from "@/lib/store/use-hotel";

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const data = useHotel();
  const unread = channelsFor(data.role).reduce((sum, channel) => {
    return sum + data.chat.filter((message) => message.channel === channel.id && message.role !== data.role && +new Date(message.created_at) > (data.lastRead[channel.id] || 0)).length;
  }, 0);

  return (
    <AppShell
      height="fill"
      variant="elevated"
      contentPadding={6}
      banner={
        data.live ? (
          <Banner
            status="success"
            container="section"
            collapsible={false}
            title="Connected to Supabase"
            description="Bookings, messages and activity are read from your database. OTA connections are not live yet."
          />
        ) : undefined
      }
      sideNav={
        <SideNav
          collapsible
          header={<SideNavHeading heading="InnSync" superheading="Dirt Trails" subheading="Demo Hotel" headingHref="/" />}
          footer={
            <VStack gap={2}>
              <Selector
                label="Role"
                size="sm"
                value={data.role}
                options={[...ROLES]}
                onChange={(value) => {
                  if (value) hotel().setRole(value as Role);
                }}
              />
              <Text type="supporting" color="secondary">
                {STAFF[data.role]}
              </Text>
            </VStack>
          }
        >
          {NAV.map((item) => {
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
          })}
        </SideNav>
      }
    >
      {children}
    </AppShell>
  );
}
