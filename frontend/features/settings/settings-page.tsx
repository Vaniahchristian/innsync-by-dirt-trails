"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { hotel } from "@/lib/domain/engine";
import { THEMES, type ThemeMode } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";
import { MailboxCard } from "./mailbox-card";

export function SettingsPage() {
  const data = useHotel();
  if (!data.ready) return <p className="text-muted-foreground">Loading settings…</p>;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-muted-foreground">Manage your workspace appearance and email connections.</p>
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Appearance</CardTitle>
            <CardDescription>Choose how InnSync appears on this device.</CardDescription>
          </CardHeader>
          <CardContent>
            <Field>
              <FieldLabel>Theme</FieldLabel>
              <Select
                value={data.theme}
                onValueChange={(value) => {
                  if (value) hotel().setTheme(value as ThemeMode);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {THEMES.map((theme) => (
                    <SelectItem key={theme} value={theme}>
                      {theme[0].toUpperCase() + theme.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Email accounts</CardTitle>
            <CardDescription>Connect inboxes and review messages with the assistant from the Email workspace.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/email">Open Email</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">Data source: {data.live ? "Supabase" : "Demo data in this browser"}</p>
      <Collapsible defaultOpen={false}>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" className="group flex h-auto w-full justify-between px-0 py-2 text-lg font-semibold hover:bg-transparent">
            Advanced mail and calendar setup
            <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className={cn("pt-2")}>
          <MailboxCard />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}