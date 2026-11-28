import { dadd } from "./seed";
import type { Booking, ChannelInventory, RoomUnit } from "./types";

export function isActive(booking: Booking) {
  return booking.status !== "Cancelled";
}

export function overlaps(booking: Booking, checkIn: string, checkOut: string) {
  return booking.check_in < checkOut && checkIn < booking.check_out;
}



export function unitsOf(units: RoomUnit[], type: string) {
  return units.filter((unit) => unit.type === type);
}

export function freeUnit(bookings: Booking[], units: RoomUnit[], type: string, checkIn: string, checkOut: string, skip?: string) {
  const taken = new Set(
    bookings
      .filter((booking) => isActive(booking) && booking.id !== skip && booking.room === type && booking.room_unit && overlaps(booking, checkIn, checkOut))
      .map((booking) => booking.room_unit as string),
  );
  return unitsOf(units, type).find((unit) => !taken.has(unit.id)) || null;
}

export function availableOn(bookings: Booking[], units: RoomUnit[], type: string, day: string) {
  const occupied = bookings.filter(
    (booking) => isActive(booking) && booking.room === type && booking.room_unit && day >= booking.check_in && day < booking.check_out,
  ).length;
  return unitsOf(units, type).length - occupied;
}

export function minAvailable(bookings: Booking[], units: RoomUnit[], type: string, checkIn: string, checkOut: string) {
  let lowest = 1e9;
  for (let day = checkIn; day < checkOut; day = dadd(day, 1)) {
    lowest = Math.min(lowest, availableOn(bookings, units, type, day));
  }
  return lowest;
}

export function scarcest(bookings: Booking[], units: RoomUnit[], roomNames: string[], today: string, maxDays: number, requireFree: boolean) {
  let best: { type: string; day: string; available: number } | null = null;
  for (const type of roomNames) {
    for (let i = 0; i <= maxDays; i++) {
      const day = dadd(today, i);
      const available = availableOn(bookings, units, type, day);
      if (requireFree && available < 1) continue;
      if (!best || available < best.available) best = { type, day, available };
    }
  }
  return best;
}

export function inventoryDrift(channelInventory: ChannelInventory[], bookings: Booking[], units: RoomUnit[], today: string) {
  return channelInventory.filter((row) => row.day >= today && row.available !== availableOn(bookings, units, row.room_type, row.day));
}

export function occupancy(bookings: Booking[], units: RoomUnit[], today: string, roomNames: string[]) {
  const total = units.length;
  const free = roomNames.reduce((sum, name) => sum + Math.max(0, availableOn(bookings, units, name, today)), 0);
  return { total, free, occupied: total - free };
}
