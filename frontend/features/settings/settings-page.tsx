"use client";

import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { hotel } from "@/lib/domain/engine";
import { ROLES, THEMES, type Role, type ThemeMode } from "@/lib/domain/types";
import { useHotel } from "@/lib/store/use-hotel";

const TOGGLES = [
  ["auto", "Automatic AI replies"],
  ["mfa", "Multi-factor authentication"],
  ["alerts", "Account security alerts"],
] as const;

export function SettingsPage() {
  const data = useHotel();
  if (!data.ready) return <Text color="secondary">Loading settings…</Text>;

  return (
    <VStack gap={4}>
      <Heading level={1}>Settings</Heading>
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Hotel profile</Heading>
            <Text color="secondary">Demo values. They are not saved.</Text>
            <TextInput label="Hotel name" value="Demo Hotel" onChange={() => undefined} isReadOnly />
            <TextInput label="Check-in" value="14:00" onChange={() => undefined} isReadOnly />
            <TextInput label="Check-out" value="11:00" onChange={() => undefined} isReadOnly />
          </VStack>
        </Card>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Preferences</Heading>
            <Selector label="Role" value={data.role} options={[...ROLES]} onChange={(value) => { if (value) hotel().setRole(value as Role); }} />
            <Text color="secondary">Data source: {data.live ? "Supabase" : "Demo, stored in this browser"}</Text>
            {TOGGLES.map(([key, label]) => (
              <Switch key={key} label={label} value={data.prefs[key]} onChange={(checked) => hotel().setPref(key, checked)} />
            ))}
            <Selector
              label="Theme"
              value={data.theme}
              options={THEMES.map((theme) => ({ value: theme, label: theme[0].toUpperCase() + theme.slice(1) }))}
              onChange={(value) => { if (value) hotel().setTheme(value as ThemeMode); }}
            />
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}
