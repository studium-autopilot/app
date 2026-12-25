import { useSyncExternalStore } from "react";

let colour: string | null = null;
const listeners = new Set<() => void>();

/** A page whose own dark colour reaches the screen's top edge gives the band over it that colour; null: the page's (`StatusBand`). */
export function setBandColour(next: string | null): void {
  if (next === colour) return;
  colour = next;
  for (const told of listeners) told();
}

const watch = (told: () => void) => {
  listeners.add(told);
  return () => void listeners.delete(told);
};
const read = () => colour;

/** The band's own colour while a page gives one: the status bar on it is light in both schemes. */
export const useBandColour = (): string | null => useSyncExternalStore(watch, read, read);
