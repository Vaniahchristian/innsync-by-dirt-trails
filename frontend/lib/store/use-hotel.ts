"use client";

import { useSyncExternalStore } from "react";
import { hotel, SERVER_SNAPSHOT } from "@/lib/domain/engine";

function subscribe(listener: () => void) {
  return hotel().subscribe(listener);
}

function getSnapshot() {
  return hotel().getSnapshot();
}

export function useHotel() {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}
