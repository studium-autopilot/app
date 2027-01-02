import type { IsoDate } from "@studium-autopilot/core";
import { displayWidth, longDay, monthName, textWidth, UNSEEN, weekdayShort } from "../../ui/text";

/**
 * How far the greeting may shrink to keep its lines before the name moves under it: as far as the eye doesn't see (`UNSEEN`),
 * so the page's display line keeps one size by the hour and by the phone, and on an iPhone stays above another page's title
 * (24 pt at 1×).
 */
const SHRINK = UNSEEN;
/**
 * What a line that can't wrap keeps to spare: the serif's estimate runs up to 1 % short of the font for a single word ("Maria",
 * "Siobhán"; measured in Chromium, iOS sets the same font a little differently), and the line would break inside it. The date
 * too: an iPhone draws it up to 1.5 % wider than estimated.
 */
const WORD_SLACK = 1.02;
const NO_BREAK_SPACE = String.fromCharCode(0xa0);

/**
 * The greeting's words by Berlin wall time, as the plugin's dashboard has them (`dashboard.js`): before 5 "Gute Nacht", before
 * 11 "Guten Morgen", before 18 "Guten Tag", else "Guten Abend".
 */
function salutation(minute: number): string {
  const hour = Math.floor(minute / 60);
  return hour < 5 ? "Gute Nacht" : hour < 11 ? "Guten Morgen" : hour < 18 ? "Guten Tag" : "Guten Abend";
}

/** The first name's words ("Anna Lena"), none where Einstellungen has no first name. */
function nameWords(name?: string): string[] {
  return (name ?? "").split(/\s+/).filter(Boolean);
}

/**
 * The name's `words` in lines at `size`, as many to a line as fit its `room` (by the line's index), broken only between words and
 * after a hyphen of their own ("Friedrich-" over "Wilhelm"), as German sets a name; a piece wider than its room stands alone.
 */
function wrap(words: readonly string[], room: (line: number) => number, size: number): string[] {
  const lines: string[] = [];
  for (const word of words) {
    (word.match(/[^-]*-|[^-]+/g) ?? [word]).forEach((piece, i) => {
      const last = lines[lines.length - 1];
      const joined = last === undefined ? null : i > 0 ? `${last}${piece}` : `${last} ${piece}`;
      if (joined !== null && displayWidth(joined, size) <= room(lines.length - 1)) lines[lines.length - 1] = joined;
      else lines.push(piece);
    });
  }
  return lines;
}

/** The date, longest first: "Mittwoch, 11. November" … "Mi, 11.11.". */
function dateForms(date: IsoDate): string[] {
  const [, month = "", day = ""] = date.split("-");
  const name = monthName(Number(month));
  const short = weekdayShort(date);
  return [
    longDay(date),
    `${short}, ${Number(day)}. ${name}`,
    `${short}, ${Number(day)}. ${name.length <= 4 ? name : `${name.slice(0, 3)}.`}`,
    `${short}, ${day}.${month}.`,
  ];
}

/** The date in its longest form that fits `width` at `size` points as drawn. */
export function dateIn(date: IsoDate, width: number, size: number): string {
  const forms = dateForms(date);
  return forms.find((form) => textWidth(form, "semibold", size) * WORD_SLACK <= width) ?? forms[forms.length - 1] ?? "";
}

export interface GreetingInput {
  /** Berlin minutes after midnight. */
  minute: number;
  name?: string;
  /** The line's width in points. */
  width: number;
  /** What stands at the first line's end and takes room from that line only: the search button. */
  aside: number;
  /** The font size in points as drawn (Dynamic Type included). */
  size: number;
}

/**
 * The greeting in the display serif beside the search button: one line; where it doesn't fit, it shrinks as far as the eye
 * doesn't see, then the name moves under the greeting's words, and a name wider than the line there breaks between its words or
 * after its hyphen ("Guten Morgen,", "Maria Johanna", "Katharina"). The name always stays: it is the student's own. The estimate
 * decides the plan; the screen lets the greeting wrap where a font runs wider, so nothing is ever cut.
 */
export function greetingIn({ minute, name: given, width, aside, size: full }: GreetingInput): {
  lines: readonly string[];
  size: number;
} {
  const words = salutation(minute);
  const name = nameWords(given);
  /** The sizes the greeting may take, largest first: its own, then half points down to `SHRINK`. */
  const sizes = [full];
  for (let size = Math.ceil(full * 2) / 2 - 0.5; size >= full * SHRINK; size -= 0.5) sizes.push(size);
  const room = (line: number) => (line === 0 ? width - aside : width);
  /** The room `line` needs at `size`: a word on its own (no space, no hyphen inside) with `WORD_SLACK`. */
  const needs = (line: string, size: number) => displayWidth(line, size) * (/ |-./.test(line) ? 1 : WORD_SLACK);
  /**
   * The greeting's forms at `size`, in the order they're tried: one line, its name one word so a wrap breaks after the comma
   * ("Guten Tag, Anna Lena"); the name whole under the greeting's words; the name broken. Under the greeting's words the name
   * keeps ordinary spaces, so a font that runs wider breaks it between words too, never inside one.
   */
  const forms = (size: number): string[][] => {
    if (!name.length) return [[words]];
    const broken = wrap(name, (line) => room(line + 1), size);
    return [
      [`${words}, ${name.join(NO_BREAK_SPACE)}`],
      [`${words},`, name.join(" ")],
      ...(broken.length > 1 ? [[`${words},`, ...broken]] : []),
    ];
  };
  for (let form = 0; form < 3; form++) {
    for (const size of sizes) {
      const lines = forms(size)[form];
      if (lines?.every((line, i) => needs(line, size) <= room(i))) return { lines, size };
    }
  }
  // A greeting or a piece of the name wider than its line even shrunk (the largest text sizes on a narrow iPhone, a very long
  // name): it shrinks as far as it must rather than break.
  const all = forms(full);
  const lines = all[all.length - 1] ?? [words];
  const fitting = Math.min(...lines.map((line, i) => room(i) / needs(line, 1)));
  // Never nothing: a page out of sight may have no room at all.
  return { lines, size: Math.max(1, Math.min(full, Math.floor(fitting * 2) / 2)) };
}
