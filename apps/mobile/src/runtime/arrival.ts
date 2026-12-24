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
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const noteStart = (name: string): void => {
  started = { name };
};

/** The first start is over: its arrival stands now, once; without a start there is none. */
export function raiseArrival(): void {
  if (started === null) return;
  standing = started;
  started = null;
  tell();
}

/** The cover has lifted off Heute. */
export function endArrival(): void {
  standing = null;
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
      if (started !== null || standing !== null) return;
      listeners.delete(check);
      resolve();
    };
    listeners.add(check);
    check();
  });
}

/**
 * Only on the branch trial/tabs: "Ersten Start ansehen (Test)" has the start to itself from here until the returned call. The
 * app's own question to the student waits that long, and no arrival rises over the app: the trial draws its own.
 */
export function openTrialStart(): () => void {
  noteStart("");
  return () => {
    started = null;
    tell();
  };
}

/** Only on the branch trial/tabs: the Vorname the open start was given; "" without one. */
export const startedName = (): string => started?.name ?? "";
