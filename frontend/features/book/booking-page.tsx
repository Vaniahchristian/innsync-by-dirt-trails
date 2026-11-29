"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { hotel } from "@/lib/domain/engine";
import { money } from "@/lib/domain/format";
import { minAvailable } from "@/lib/domain/inventory";
import { dstr } from "@/lib/domain/seed";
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

  if (!data.ready) return <p className="text-muted-foreground">Loading availability…</p>;

  const offers =
    searched && checkOut > checkIn
      ? data.roomTypes.filter((type) => data.units.some((unit) => unit.type === type.name)).map(({ name: room, rate }) => {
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Book your stay</h1>
        <Link href="/" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Staff dashboard
        </Link>
      </div>
      <p className="text-muted-foreground">This is the hotel website form. It uses the same room list as the front desk and the booking platforms.</p>
      {reference ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Your room is held</CardTitle>
          </CardHeader>
          <CardContent>
            <p>
              Reference {reference}. We will contact you at {email || phone || "the details you left"} to confirm payment.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-4 pt-5">
            <Field>
              <FieldLabel htmlFor="check-in">Check-in</FieldLabel>
              <Input id="check-in" type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value || today)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="check-out">Check-out</FieldLabel>
              <Input id="check-out" type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="guests">Guests</FieldLabel>
              <Input id="guests" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} />
            </Field>
            <Button
              onClick={() => {
                setSearched(true);
                setPicked(null);
              }}
            >
              Check availability
            </Button>
            {searched && !(checkOut > checkIn) ? (
              <p className="text-muted-foreground">Choose a check-out date after check-in.</p>
            ) : null}
            {searched && checkOut > checkIn && !offers.length ? <p className="text-muted-foreground">No rooms are available to book yet.</p> : null}
            <ul className="flex flex-col gap-2">
              {offers.map((offer) => (
                <li key={offer.room}>
                  <button
                    type="button"
                    disabled={offer.free <= 0}
                    onClick={offer.free > 0 ? () => setPicked(offer.room) : undefined}
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-colors",
                      picked === offer.room && "border-primary bg-accent",
                      offer.free <= 0 && "cursor-not-allowed opacity-50",
                    )}
                  >
                    <div className="font-medium">{offer.room}</div>
                    <p className="text-sm text-muted-foreground">
                      {offer.free > 0
                        ? `${money(offer.rate * offer.nights)} for ${offer.nights} night(s) · ${offer.free} left`
                        : "Sold out for these dates"}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
            {picked ? (
              <div className="flex flex-col gap-4 border-t pt-4">
                <h2 className="text-lg font-semibold">{picked}</h2>
                <Field>
                  <FieldLabel htmlFor="guest-name">Full name</FieldLabel>
                  <Input id="guest-name" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="guest-phone">Phone</FieldLabel>
                  <Input id="guest-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="guest-email">Email</FieldLabel>
                  <Input id="guest-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Button onClick={() => void confirm()}>Confirm booking</Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
