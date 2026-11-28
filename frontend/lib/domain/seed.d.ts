import type { Activity, Booking, BookingEngine, ChannelInventory, ChatMessage, GuestMessage, Payment, SyncJob } from "./types";

export interface SeedData {
  bookings: Booking[];
  messages: GuestMessage[];
  activity: Activity[];
  payments: Payment[];
  chat: ChatMessage[];
  chinv: ChannelInventory[];
  syncs: SyncJob[];
  engines: BookingEngine[];
}

export function genSeed(now: Date): SeedData;
export const PL: string[];
export const OTAS: string[];
export const PFX: Record<string, string>;
export const ROOMS: [string, number][];
export const UNITS: { id: string; type: string }[];
export function dstr(t: number | Date | string): string;
export function dadd(s: string, n: number): string;
