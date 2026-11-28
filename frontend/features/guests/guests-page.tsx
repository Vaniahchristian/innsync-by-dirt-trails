"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import { Link } from "@astryxdesign/core/Link";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { VStack } from "@astryxdesign/core/Layout";
import { useHotel } from "@/lib/store/use-hotel";

interface GuestRow {
  [key: string]: unknown;
  id: string;
  guest: string;
  latest: string;
  ref: string;
  source: string;
  stays: number;
}

export function GuestsPage() {
  const data = useHotel();
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    return [...new Set(data.bookings.map((booking) => booking.guest))]
      .filter((guest) => guest.toLowerCase().includes(query.toLowerCase()))
      .sort()
      .map((guest) => {
        const stays = data.bookings.filter((booking) => booking.guest === guest).sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
        return { id: guest, guest, latest: `${stays[0].id} · ${stays[0].room}`, ref: stays[0].id, source: stays[0].platform, stays: stays.length };
      });
  }, [data.bookings, query]);

  if (!data.ready) return <Text color="secondary">Loading guests…</Text>;

  const columns: TableColumn<GuestRow>[] = [
    { key: "guest", header: "Guest" },
    { key: "latest", header: "Latest booking", renderCell: (row) => <Link as={NextLink} href={`/bookings?ref=${row.ref}`}>{row.latest}</Link> },
    { key: "source", header: "Source" },
    { key: "stays", header: "Stays" },
  ];

  return (
    <VStack gap={4}>
      <Heading level={1}>Guests</Heading>
      <TextInput label="Search guests" value={query} onChange={setQuery} placeholder="Name" />
      <Table data={rows} columns={columns} idKey="id" density="compact" hasHover />
      {rows.length === 0 ? <Text color="secondary">No guests found.</Text> : null}
    </VStack>
  );
}
