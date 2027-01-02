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
const fits = (code: string, width: number, size: number) =>
  textWidth(code, "semibold", size) * LEAST_CODE <= width - 2 * SIDE;

/** `lead`, "…" and the longest end of `code` that fits. */
function endOf(code: string, lead: string, width: number, size: number): string | null {
  for (let from = lead.length + 1; from <= code.length - LEAST_LETTERS; from++) {
    const end = code.slice(from);
    if (/^[\p{L}\d]/u.test(end) && fits(lead + CUT + end, width, size)) return `${lead}…${end}`;
  }
  return null;
}

/** A code's forms for a chip, the best first: whole, else its first letter and its end ("G…GM_1" for Gesch_BE_GM_1), else its end. */
function formsOf(code: string, width: number, size: number): string[] {
  if (fits(code, width, size)) return [code];
  return [endOf(code, code.slice(0, 1), width, size), endOf(code, "", width, size)].filter((form) => form !== null);
}

/**
 * What a chip `width` wide says for one of `codes`, at `size` points: the best form that no other of them has. The codes of a
 * programme begin alike, and cut at the end every module of the History degrees read the same in a phone's month. Null where no
 * form fits or each could stand for another module as well: no code is better than one that misleads.
 */
export function codeReader(codes: Iterable<string>, size: number): (code: string, width: number) => string | null {
  const all = [...new Set(codes)];
  const known = new Map<number, ReadonlyMap<string, string | null>>();
  const readAt = (width: number) => {
    const forms = all.map((code) => [code, formsOf(code, width, size)] as const);
    const uses = new Map<string, number>();
    for (const form of forms.flatMap(([, own]) => own)) uses.set(form, (uses.get(form) ?? 0) + 1);
    return new Map(forms.map(([code, own]) => [code, own.find((form) => uses.get(form) === 1) ?? null]));
  };
  return (code, width) => {
    const whole = Math.floor(width);
    const texts = known.get(whole) ?? readAt(whole);
    known.set(whole, texts);
    return texts.get(code) ?? null;
  };
}
