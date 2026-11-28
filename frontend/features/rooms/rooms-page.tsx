"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput } from "@astryxdesign/core/DateInput";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Selector } from "@astryxdesign/core/Selector";
import { Table } from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { TextInput } from "@astryxdesign/core/TextInput";
import { hotel } from "@/lib/domain/engine";
import { formatDay, money } from "@/lib/domain/format";
import { availableOn, freeUnit, minAvailable, unitsOf } from "@/lib/domain/inventory";
import { dadd, dstr, ROOMS } from "@/lib/domain/seed";
import { useHotel } from "@/lib/store/use-hotel";

const PAYMENTS = ["Cash", "Mobile Money", "Card", "Pay later"];

export function RoomsPage() {
  const data = useHotel();
  const today = dstr(Date.now());
  const [guest, setGuest] = useState("");
  const [room, setRoom] = useState("Classic Room");
  const [checkIn, setCheckIn] = useState(today);
  const [nights, setNights] = useState("1");
  const [guests, setGuests] = useState("1");
  const [pay, setPay] = useState("Cash");
  const [note, setNote] = useState("");

  if (!data.ready) return <Text color="secondary">Loading rooms…</Text>;

  const stayNights = Math.max(1, Math.min(30, Number(nights) || 1));
  const checkOut = dadd(checkIn || today, stayNights);
  const days = Array.from({ length: 14 }, (_, index) => dadd(today, index));
  const gridRows = ROOMS.map(([type]) => ({
    id: type,
    type,
    ...Object.fromEntries(days.map((day) => [day, String(Math.max(0, availableOn(data.bookings, data.units, type, day)))])),
  }));
  const gridColumns: TableColumn<(typeof gridRows)[number]>[] = [
    { key: "type", header: "Room type" },
    ...days.map((day) => ({ key: day, header: `${day.slice(8)}/${day.slice(5, 7)}` })),
  ];

  function check() {
    const unit = freeUnit(data.bookings, data.units, room, checkIn, checkOut);
    const free = minAvailable(data.bookings, data.units, room, checkIn, checkOut);
    setNote(unit ? `${free} ${room} room(s) free for those dates. This booking would get ${unit.id}.` : `No ${room} is free for those dates. Try another room type or date.`);
  }

  async function book() {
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
      room,
      check_in: checkIn,
      check_out: checkOut,
      guests: Math.max(1, Number(guests) || 1),
      payment: later ? "Unpaid" : "Paid",
      method: pay,
      status: checkIn === today ? "Checked In" : "Confirmed",
      eta: "Walk-in",
    });
    if (result.ok) {
      setNote(`Booked ${result.booking.id}: ${room}, room ${result.booking.room_unit}. Every other channel is being updated automatically.`);
      hotel().notify("Walk-in booked: " + result.booking.room_unit);
      setGuest("");
      return;
    }
    setNote("Rejected: no room of this type is free for those dates. Nothing was booked.");
    hotel().notify("No room free. Double booking prevented.");
  }

  return (
    <VStack gap={4}>
      <Heading level={1}>Rooms and availability</Heading>
      <Text color="secondary">Every booking, from a platform, your website or the front desk, is checked against the same list of rooms. If none is free, the request is rejected.</Text>
      <Grid columns={{ minWidth: 240, max: 4, repeat: "fit" }} gap={4}>
        {ROOMS.map(([type, rate]) => {
          const units = unitsOf(data.units, type);
          const free = Math.max(0, availableOn(data.bookings, data.units, type, today));
          const held = units.filter((unit) => data.bookings.some((booking) => booking.status !== "Cancelled" && booking.room_unit === unit.id && today >= booking.check_in && today < booking.check_out)).length;
          return (
            <Card key={type}>
              <VStack gap={1}>
                <Heading level={3}>{type}</Heading>
                <Text color="secondary">{money(rate)} per night · {units.length} rooms</Text>
                <Text weight="semibold">{free} free tonight</Text>
                <Text type="supporting" color="secondary">{held} held by a channel tonight</Text>
              </VStack>
            </Card>
          );
        })}
      </Grid>
      <Card>
        <VStack gap={3}>
          <Heading level={2}>Free rooms, next 14 days</Heading>
          <Table data={gridRows} columns={gridColumns} idKey="id" density="compact" />
        </VStack>
      </Card>
      <Grid columns={{ minWidth: 320, max: 2, repeat: "fit" }} gap={4}>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Walk-in or manual booking</Heading>
            <TextInput label="Guest name" value={guest} onChange={setGuest} />
            <Selector label="Room type" value={room} options={ROOMS.map((item) => item[0])} onChange={(value) => { if (value) setRoom(value); }} />
            <DateInput label="Check-in" value={checkIn as never} onChange={(value) => setCheckIn(value || today)} />
            <TextInput label="Nights" value={nights} onChange={setNights} inputMode="numeric" />
            <TextInput label="Guests" value={guests} onChange={setGuests} inputMode="numeric" />
            <Selector label="Payment" value={pay} options={PAYMENTS} onChange={(value) => { if (value) setPay(value); }} />
            <HStack gap={2}>
              <Button label="Check availability" variant="secondary" onClick={check} />
              <Button label="Create booking" variant="primary" onClick={() => void book()} />
            </HStack>
            {note ? <Text>{note}</Text> : null}
            <Text type="supporting" color="secondary">A walk-in uses the same availability check as every other channel.</Text>
          </VStack>
        </Card>
        <Card>
          <VStack gap={3}>
            <Heading level={2}>Double-booking test</Heading>
            <Text color="secondary">Sends more requests than there are free rooms, from different channels at the same moment, for the scarcest room type in the next 3 days.</Text>
            <HStack gap={2}>
              <Button label="Run test" variant="primary" onClick={() => void hotel().runDrill()} />
              {data.drill ? <Button label="Clear result" variant="secondary" onClick={() => hotel().clearDrill()} /> : null}
            </HStack>
            {data.drill ? (
              <VStack gap={2}>
                <Table
                  data={data.drill.rows.map((row, index) => ({ id: String(index), channel: row.channel, result: row.ok ? `Booked ${row.id} · room ${row.unit}` : "Rejected, no room free" }))}
                  columns={[
                    { key: "channel", header: "Request from" },
                    { key: "result", header: "Result" },
                  ]}
                  idKey="id"
                  density="compact"
                />
                <Text type="supporting" color="secondary">{data.drill.type}, {formatDay(data.drill.day)}: {data.drill.before} free before {data.drill.rows.length} requests arrived together.</Text>
              </VStack>
            ) : null}
            <Text type="supporting" color="secondary">{data.live ? "In live mode the database decides. create_booking() locks the room type." : "This test creates demo bookings that hold rooms."}</Text>
          </VStack>
        </Card>
      </Grid>
    </VStack>
  );
}
