/** What a key press carries that `isRefreshKey` reads (a DOM `KeyboardEvent` has it). */
export interface KeyPress {
  key: string;
  /** The physical key, whatever the layout types with it ("KeyR" for the key a US keyboard labels R). */
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/** A letter of the Latin alphabet, as a layout like German, French or Dvorak types it. */
const LATIN = /^[a-z]$/i;

/**
 * The keys a browser reloads with, which in the Windows app start the full refresh instead (`RefreshButton`): F5 and Ctrl+R, also
 * with Shift or Ctrl (Ctrl+F5, Ctrl+Shift+R). R is the letter the layout types; where it types none of the Latin alphabet
 * (Cyrillic, Greek: "к" there), the key in R's place, as Windows' own shortcuts do. Not with Alt, so AltGr (Ctrl+Alt on Windows)
 * typing a character never refreshes.
 */
export function isRefreshKey(press: KeyPress): boolean {
  if (press.altKey || press.metaKey) return false;
  if (press.key === "F5") return true;
  if (!press.ctrlKey) return false;
  return LATIN.test(press.key) ? press.key.toLowerCase() === "r" : press.code === "KeyR";
}
