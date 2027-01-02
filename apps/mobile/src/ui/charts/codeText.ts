/** What a chip for a module's code can say in its width (`CodeChip`), by the letters' widths. */
import { textWidth } from "../text/textWidth";

/** The least share of its size a code is drawn at. */
export const LEAST_CODE = 0.7;
/** What a chip's padding and frame take on each side. */
const SIDE = 3;
/** "…" is about as wide as a "W". */
const CUT = "W";
/** A shorter end names no module. */
const LEAST_LETTERS = 2;

/** Whether `code` stays readable in a chip `width` wide, at `size` points. */
export const codeFits = (code: string, width: number, size: number) =>
  textWidth(code, "semibold", size) * LEAST_CODE <= width - 2 * SIDE;

/**
 * A code as a chip can show it: whole, or its first letter and its end ("G…GM_1" for Gesch_BE_GM_1), since the codes of a
 * programme begin alike and differ at the end: cut there, every module of the History degrees read the same in a phone's month.
 * Null where not even that fits.
 */
export function codeIn(code: string, width: number, size: number): string | null {
  if (codeFits(code, width, size)) return code;
  const first = code.slice(0, 1);
  for (let from = 2; from <= code.length - LEAST_LETTERS; from++) {
    const end = code.slice(from);
    if (/^[\p{L}\d]/u.test(end) && codeFits(first + CUT + end, width, size)) return `${first}…${end}`;
  }
  return null;
}
