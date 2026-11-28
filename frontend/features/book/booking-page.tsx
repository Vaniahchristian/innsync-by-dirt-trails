"use client";

import { useEffect, useState } from "react";
import NextLink from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DateInput } from "@astryxdesign/core/DateInput";
import { HStack, VStack } from "@astryxdesign/core/Layout";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { TextInput } from "@astryxdesign/core/TextInput";
import { hotel } from "@/lib/domain/engine";
import { money } from "@/lib/domain/format";
import { minAvailable } from "@/lib/domain/inventory";
import { dstr, ROOMS } from "@/lib/domain/seed";
import { useHotel } from "@/lib/store/use-hotel";

export function BookingPage() {
  const data = useHotel();
  const today = dstr(Date.now());
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("2");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  useEffect(() => {
    hotel().start();
  }, []);

  if (!data.ready) return <Text color="secondary">Loading availability…</Text>;

  const offers = searched && checkOut > checkIn
    ? ROOMS.map(([room, rate]) => {
        const nights = Math.max(1, Math.round((+new Date(checkOut) - +new Date(checkIn)) / 86400000));
        return { room, rate, nights, free: minAvailable(data.bookings, data.units, room, checkIn, checkOut) };
      })
    : [];

  async function confirm() {
    if (!picked || !name.trim()) {
      hotel().notify("Enter your name and choose a room.");
      return;
    }
    const result = await hotel().createBooking({
      platform: "Website",
      guest: name.trim(),
      room: picked,
      check_in: checkIn,
      check_out: checkOut,
      guests: Math.max(1, Number(guests) || 1),
      payment: "Unpaid",
      status: "Pending",
    });
    if (!result.ok) {
      hotel().notify("That room was just taken. Choose another.");
      setPicked(null);
      return;
    }
    setReference(result.booking.id);
    hotel().notify("Room held: " + result.booking.id);
  }

  return (
    <VStack gap={4}>
      <HStack hAlign="between" vAlign="center">
        <Heading level={1}>Book your stay</Heading>
        <Link as={NextLink} href="/">Staff dashboard</Link>
      </HStack>
      <Text color="secondary">This is the hotel website form. It uses the same room list as the front desk and the booking platforms.</Text>
      {reference ? (
        <Card>
          <VStack gap={2}>
            <Heading level={2}>Your room is held</Heading>
            <Text>Reference {reference}. We will contact you at {email || phone || "the details you left"} to confirm payment.</Text>
          </VStack>
        </Card>
      ) : (
        <Card>
          <VStack gap={3}>
            <DateInput label="Check-in" value={checkIn as never} onChange={(value) => setCheckIn(value || today)} />
            <DateInput label="Check-out" value={(checkOut || undefined) as never} onChange={(value) => setCheckOut(value || "")} />
            <TextInput label="Guests" value={guests} onChange={setGuests} inputMode="numeric" />
            <Button label="Check availability" variant="primary" onClick={() => { setSearched(true); setPicked(null); }} />
            {searched && !(checkOut > checkIn) ? <Text color="secondary">Choose a check-out date after check-in.</Text> : null}
            <List>
              {offers.map((offer) => (
                <ListItem
                  key={offer.room}
                  label={offer.room}
                  description={offer.free > 0 ? `${money(offer.rate * offer.nights)} for ${offer.nights} night(s) · ${offer.free} left` : "Sold out for these dates"}
                  isSelected={picked === offer.room}
                  onClick={offer.free > 0 ? () => setPicked(offer.room) : undefined}
                />
              ))}
            </List>
            {picked ? (
              <VStack gap={3}>
                <Heading level={2}>{picked}</Heading>
                <TextInput label="Full name" value={name} onChange={setName} />
                <TextInput label="Phone" value={phone} onChange={setPhone} />
                <TextInput label="Email" value={email} onChange={setEmail} type="email" />
                <Button label="Confirm booking" variant="primary" onClick={() => void confirm()} />
              </VStack>
            ) : null}
          </VStack>
        </Card>
      )}
    </VStack>
  );
}
