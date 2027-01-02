import { useSyncExternalStore } from "react";

/** What the arrival needs from the first start. */
export interface Start {
  /** The Vorname as typed; "" without one. */
  name: string;
}

/**
 * Kept outside the first start: the demo's sign-in sets the student up, and its screen is gone before its login answers. Set as the
 * student presses Verbinden or Später, so data restored from another device brings no arrival.
 */
let started: Start | null = null;
/** The start whose arrival stands over Heute. */
let standing: Start | null = null;
/** Heute is there, and the student is still taking it in. */
let looking = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const noteStart = (name: string): void => {
  started = { name };
};

/** The first start is over: its arrival stands now, once; false without a start, which has none. */
export function raiseArrival(): boolean {
  if (started === null) return false;
  standing = started;
  started = null;
  tell();
  return true;
}

/** The cover has lifted off Heute. For `lookMs` more the student sees nothing but Heute: no question of the system's comes over it. */
export function endArrival(lookMs = 0): void {
  standing = null;
  looking = lookMs > 0;
  if (looking)
    setTimeout(() => {
      looking = false;
      tell();
    }, lookMs);
  tell();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The start whose arrival stands, for the cover and for the system's bar over it. */
export const useArrival = (): Start | null =>
  useSyncExternalStore(
    subscribe,
    () => standing,
    () => null,
  );

/** Resolves once no arrival stands or is about to: what the system asks the student comes after it, never over it. */
export function arrivalOver(): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (started !== null || standing !== null || looking) return;
      listeners.delete(check);
      resolve();
    };
    listeners.add(check);
    check();
  });
}
