"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hotel } from "@/lib/domain/engine";
import { formatDay, money } from "@/lib/domain/format";
import { availableOn, freeUnit, minAvailable, unitsOf } from "@/lib/domain/inventory";
import { dadd, dstr } from "@/lib/domain/seed";
import { useHotel } from "@/lib/store/use-hotel";

const PAYMENTS = ["Cash", "Mobile Money", "Card", "Pay later"];

export function RoomsPage() {
  const data = useHotel();
  const today = dstr(Date.now());
  const [guest, setGuest] = useState("");
  const [room, setRoom] = useState("");
  const [checkIn, setCheckIn] = useState(today);
  const [nights, setNights] = useState("1");
  const [guests, setGuests] = useState("1");
  const [pay, setPay] = useState("Cash");
  const [note, setNote] = useState("");

  if (!data.ready) return <p className="text-sm text-muted-foreground">Loading rooms…</p>;

  const stayNights = Math.max(1, Math.min(30, Number(nights) || 1));
  const checkOut = dadd(checkIn || today, stayNights);
  const days = Array.from({ length: 14 }, (_, index) => dadd(today, index));
  type GridRow = { id: string; type: string } & Record<string, string>;
  const roomTypes = data.roomTypes.filter((type) => data.units.some((unit) => unit.type === type.name));
  const selectedRoom = roomTypes.some((type) => type.name === room) ? room : roomTypes[0]?.name || "";
  const gridRows: GridRow[] = roomTypes.map(({ name: type }) => ({
    id: type,
    type,
    ...Object.fromEntries(days.map((day) => [day, String(Math.max(0, availableOn(data.bookings, data.units, type, day)))])),
  }));

  function check() {
    if (!selectedRoom) return;
    const unit = freeUnit(data.bookings, data.units, selectedRoom, checkIn, checkOut);
    const free = minAvailable(data.bookings, data.units, selectedRoom, checkIn, checkOut);
    setNote(
      unit
        ? `${free} ${selectedRoom} room(s) free for those dates. This booking would get ${unit.id}.`
        : `No ${selectedRoom} is free for those dates. Try another room type or date.`,
    );
  }

  async function book() {
    if (!selectedRoom) return;
    if (!guest.trim()) {
      hotel().notify("Enter the guest name first.");
      return;
    }
    if (checkIn < today) {
      hotel().notify("Check-in cannot be in the past.");
      return;
    }
    const later = pay === "Pay later";
    const result = await hotel().createBooking({
      platform: "Walk-in",
      guest: guest.trim(),
      room: selectedRoom,
      check_in: checkIn,
      check_out: checkOut,
      guests: Math.max(1, Number(guests) || 1),
      payment: later ? "Unpaid" : "Paid",
      method: pay,
      status: checkIn === today ? "Checked In" : "Confirmed",
      eta: "Walk-in",
    });
    if (result.ok) {
      setNote(`Booked ${result.booking.id}: ${selectedRoom}, room ${result.booking.room_unit}. Every other channel is being updated automatically.`);
      hotel().notify("Walk-in booked: " + result.booking.room_unit);
      setGuest("");
      return;
    }
    setNote("Rejected: no room of this type is free for those dates. Nothing was booked.");
    hotel().notify("No room free. Double booking prevented.");
  }

  const drillRows =
    data.drill?.rows.map((row, index) => ({
      id: String(index),
      channel: row.channel,
      result: row.ok ? `Booked ${row.id} · room ${row.unit}` : "Rejected, no room free",
    })) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Rooms and availability</h1>
      <p className="text-sm text-muted-foreground">
        Every booking, from a platform, your website or the front desk, is checked against the same list of rooms. If none is free, the request is rejected.
      </p>

      {roomTypes.length ? <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
        {roomTypes.map(({ name: type, rate }) => {
          const units = unitsOf(data.units, type);
          const free = Math.max(0, availableOn(data.bookings, data.units, type, today));
          const held = units.filter((unit) =>
            data.bookings.some(
              (booking) =>
                booking.status !== "Cancelled" && booking.room_unit === unit.id && today >= booking.check_in && today < booking.check_out,
            ),
          ).length;
          return (
            <Card key={type}>
              <CardContent className="flex flex-col gap-1 pt-5">
                <h3 className="text-base font-semibold">{type}</h3>
                <p className="text-sm text-muted-foreground">
                  {money(rate)} per night · {units.length} rooms
                </p>
                <p className="font-semibold">{free} free tonight</p>
                <p className="text-xs text-muted-foreground">{held} held by a channel tonight</p>
              </CardContent>
            </Card>
          );
        })}
      </div> : <Card><CardContent className="pt-5 text-sm text-muted-foreground">No rooms are configured yet. Add room types and room units to your inventory to see availability here.</CardContent></Card>}

      {roomTypes.length ? <Card>
        <CardHeader>
          <CardTitle>Free rooms, next 14 days</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Room type</TableHead>
                {days.map((day) => (
                  <TableHead key={day} className="text-right">
                    {day.slice(8)}/{day.slice(5, 7)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {gridRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.type}</TableCell>
                  {days.map((day) => (
                    <TableCell key={day} className="text-right tabular-nums">
                      {row[day]}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card> : null}

      {roomTypes.length ? <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(320px,1fr))]">
        <Card>
          <CardHeader>
            <CardTitle>Walk-in or manual booking</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Field>
              <FieldLabel>Guest name</FieldLabel>
              <Input value={guest} onChange={(event) => setGuest(event.target.value)} />
            </Field>
            <Field>
              <FieldLabel>Room type</FieldLabel>
              <Select value={selectedRoom} onValueChange={(value) => value && setRoom(value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roomTypes.map((item) => (
                    <SelectItem key={item.name} value={item.name}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>Check-in</FieldLabel>
              <Input type="date" value={checkIn} onChange={(event) => setCheckIn(event.target.value || today)} />
            </Field>
            <Field>
              <FieldLabel>Nights</FieldLabel>
              <Input value={nights} onChange={(event) => setNights(event.target.value)} inputMode="numeric" />
            </Field>
            <Field>
              <FieldLabel>Guests</FieldLabel>
              <Input value={guests} onChange={(event) => setGuests(event.target.value)} inputMode="numeric" />
            </Field>
            <Field>
              <FieldLabel>Payment</FieldLabel>
              <Select value={pay} onValueChange={(value) => value && setPay(value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENTS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={check}>
                Check availability
              </Button>
              <Button onClick={() => void book()}>Create booking</Button>
            </div>
            {note ? <p className="text-sm">{note}</p> : null}
            <p className="text-xs text-muted-foreground">A walk-in uses the same availability check as every other channel.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Double-booking test</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Sends more requests than there are free rooms, from different channels at the same moment, for the scarcest room type in the next 3 days.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void hotel().runDrill()}>Run test</Button>
              {data.drill ? (
                <Button variant="secondary" onClick={() => hotel().clearDrill()}>
                  Clear result
                </Button>
              ) : null}
            </div>
            {data.drill ? (
              <div className="flex flex-col gap-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Request from</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {drillRows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell>{row.channel}</TableCell>
                        <TableCell>{row.result}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <p className="text-xs text-muted-foreground">
                  {data.drill.type}, {formatDay(data.drill.day)}: {data.drill.before} free before {data.drill.rows.length} requests arrived together.
                </p>
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {data.live
                ? "In live mode the database decides. create_booking() locks the room type."
                : "This test creates demo bookings that hold rooms."}
            </p>
          </CardContent>
        </Card>
      </div> : null}
    </div>
  );
}
