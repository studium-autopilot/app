import { useSyncExternalStore } from "react";

let confirming = false;
const listeners = new Set<() => void>();

/**
 * Signed in, but what the university says about the student isn't confirmed yet. The demo's sign-in sets the app up at once, behind
 * a first start that still has a question: Heute's arrival waits for the answer.
 */
export function holdArrival(on: boolean): void {
  if (confirming === on) return;
  confirming = on;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useArrivalHeld = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => confirming,
    () => false,
  );
