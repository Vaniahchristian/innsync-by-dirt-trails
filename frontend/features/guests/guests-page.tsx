"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useHotel } from "@/lib/store/use-hotel";

interface GuestRow {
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
  const rows = useMemo((): GuestRow[] => {
    return [...new Set(data.bookings.map((booking) => booking.guest))]
      .filter((guest) => guest.toLowerCase().includes(query.toLowerCase()))
      .sort()
      .map((guest) => {
        const stays = data.bookings.filter((booking) => booking.guest === guest).sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
        return { id: guest, guest, latest: `${stays[0].id} · ${stays[0].room}`, ref: stays[0].id, source: stays[0].platform, stays: stays.length };
      });
  }, [data.bookings, query]);

  if (!data.ready) return <p className="text-sm text-muted-foreground">Loading guests…</p>;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Guests</h1>
      <Field className="max-w-sm">
        <FieldLabel>Search guests</FieldLabel>
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name" />
      </Field>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Guest</TableHead>
            <TableHead>Latest booking</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Stays</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>{row.guest}</TableCell>
              <TableCell>
                <Link href={`/bookings?ref=${row.ref}`} className="text-primary underline-offset-4 hover:underline">
                  {row.latest}
                </Link>
              </TableCell>
              <TableCell>{row.source}</TableCell>
              <TableCell>{row.stays}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No guests found.</p> : null}
    </div>
  );
}