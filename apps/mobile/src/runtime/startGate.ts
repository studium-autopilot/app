import { useSyncExternalStore } from "react";

/**
 * What of Heute may be made yet. Its page is made in one go, which stops everything that moves for as long: the first start holds
 * it back until nothing on it does, and what lies under the week, which nobody sees then, until it is over.
 */
export type Held = "heute" | "lists";

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

let held: readonly Held[] = [];

export function holdBack(parts: readonly Held[]): void {
  held = parts;
  tell();
}

export const useHeldBack = (part: Held): boolean =>
  useSyncExternalStore(
    subscribe,
    () => held.includes(part),
    () => false,
  );

let confirming = false;

/**
 * Signed in, but what the university says about the student isn't confirmed yet. The demo's sign-in sets the app up at once, behind
 * a first start that still has a question: Heute's arrival waits for the answer.
 */
export function holdArrival(on: boolean): void {
  if (confirming === on) return;
  confirming = on;
  tell();
}

export const useArrivalHeld = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => confirming,
    () => false,
  );
