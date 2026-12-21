import type { PromptModel, SheetModel } from "./dialogModel";

/**
 * The sheet or prompt Android shows (`DialogHost` draws it), one at a time, the next waiting until it closes. Module state, as
 * iOS's own sheet and alert are global: the callers are plain functions (a long press, a menu's choice) with no view to hold it.
 */
export type Dialog =
  /** `choose` gets the tapped row's index, or null when the sheet was dismissed. */
  | { kind: "sheet"; sheet: SheetModel; choose: (index: number | null) => void }
  | { kind: "prompt"; prompt: PromptModel };

export interface ShownDialog {
  /** New for each dialog, so the host draws a dialog that follows another afresh. */
  id: number;
  dialog: Dialog;
}

let shown: ShownDialog | null = null;
const waiting: ShownDialog[] = [];
const listeners = new Set<() => void>();
let lastId = 0;

const notify = () => listeners.forEach((listener) => listener());

export function showDialog(dialog: Dialog): void {
  const entry = { id: ++lastId, dialog };
  if (shown) {
    waiting.push(entry);
    return;
  }
  shown = entry;
  notify();
}

/** Closes `entry` before its handler runs, so a handler that opens the next sheet (deck menu › Modul) shows it. */
export function closeDialog(entry: ShownDialog): void {
  if (shown !== entry) return;
  shown = waiting.shift() ?? null;
  notify();
}

export function shownDialog(): ShownDialog | null {
  return shown;
}

export function subscribeDialogs(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
