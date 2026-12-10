/**
 * Where a line of the app may break: a meta line only between its parts, a room only after its comma, a word unhyphenated
 * (docs/design.md, "Meta lines"). Non-breaking spaces and invisible word joiners; the text reads and VoiceOver speaks the same.
 */
import { textWidth, type Face } from "./textWidth";
import { unbreakable } from "./typeset";

/** Parts this long stay on one line: at 13 pt that is well under a phone's meta line. */
const KEEP = 24;

/**
 * A meta line breaks only between its parts, and a " · " stays at the end of a line: "Mo 12.10. · 10:15–11:45 · 1 Unterlage"
 * no longer leaves "1" at the end of one line and "Unterlage" on the next, nor starts one with "·". A part of up to 24 letters
 * stays whole ("Prüfung Sa 30.01.", "Kupferbau, Hörsaal 25"), a long word in it unhyphenated ("Prüfungsvorberei-/tung", review
 * o2). Longer ones (ILIAS's own properties, a room change) may still break inside, but never between a number and the word
 * before it ("Hörsaal / 21", "S. / 2"; a list of numbers, "S. 2, 5, 9", still breaks after its commas) nor at the dash of a range:
 * "10:00–11:00" read as two times when "11:00" began the next line. A line kept once stays as it is (`DenseRow` keeps every
 * meta line, also one its caller kept). `keep`: a narrower place keeps only shorter parts whole ("noch nichts abgehakt ·" was
 * wider than an iPad portrait tile, so the line broke before its "·", review o3). `room`: the line the caller measured; a part
 * or a range kept whole must fit it too, else it breaks between its words, or after its dash, rather than inside one (at large
 * text sizes "Neue Aula, Audimax" was wider than a phone row's text and broke "Au-/dimax").
 */
export function keepParts(meta: string, keep = KEEP, room?: LineRoom): string {
  // With the " ·" a part may end in, held to it by its no-break space.
  const fits = (text: string) => !room || textWidth(text, room.face, room.size) + DOT_AFTER * room.size <= room.width;
  return meta
    .split(/[ \u00a0]· /)
    .map((part) => keepRange(keepsWhole(part, keep) && fits(part) ? keepWhole(part) : keepNumbers(part, fits), fits))
    // eslint-disable-next-line studium/meta-line -- re-joins the parts joinParts joined, with a no-break space before the "·"
    .join("\u00a0· ");
}

/** What may follow a kept unit on its line, the no-break space and the middle dot, in em as `textWidth` counts them. */
const DOT_AFTER = 0.83;

/** The line a text is set in, as its caller measured it: its width and the text's size in points, and its face. */
export interface LineRoom {
  width: number;
  size: number;
  face?: Face;
}

/** Whether `keepParts` keeps a part this long on one line (its word joiners not counted). */
export function keepsWhole(part: string, keep = KEEP): boolean {
  return part.replace(/⁠/g, "").length <= keep;
}

/**
 * A room as one unit that breaks only after its comma: "Neue Aula, / Hörsaal 10", never "Hörsaal / 10" (the struck old room
 * of a week box, review o2).
 */
export function keepRoom(room: string): string {
  return room
    .split(", ")
    .map((part) => part.replace(/ /g, "\u00a0"))
    .join(", ");
}

/** A word long enough for `typeset`'s soft hyphens and not marked whole yet: its end, without a word joiner after it. */
const UNMARKED_WORD = /[A-Za-zÄÖÜäöüß]{12,}(?![A-Za-zÄÖÜäöüß\u2060])/g;

/**
 * Words of up to `max` letters without `typeset`'s soft hyphens, so they move to the next line whole ("Kartoffelsa-/lat" in a
 * Mensa day, review o2): an invisible word joiner right after the word tells `typeset` to leave it alone. The word itself stays
 * as written, so VoiceOver, Voice Control and a search read it whole (a joiner every ten letters split "Schwerpunk" from
 * "tbereiche"). Longer ones keep their soft hyphens.
 */
export function wholeWords(text: string, max = Infinity): string {
  return text.replace(UNMARKED_WORD, (word) => (word.length > max ? word : `${word}\u2060`));
}

/**
 * A file name's joints as places to break, where it is wider than its line: an invisible break after each "_" and "/" of a
 * token too wide for `room`. ILIAS's file names join their words so ("Vorlesung_4_Kerndichten_und_Histogramme",
 * "Codes/Skripte/Daten/Aufzeichnungen"), and Chromium and iOS see no break in them, so a row's title broke inside a word
 * ("Vorlesung_4_Kerndichten_und_Hist|ogramme", at the standard size on a phone). A token whose pieces between its soft hyphens
 * fit ("Video_22_Zu-/sammenfassung_und_Ausblick") keeps its breaks as before; without a room nothing changes.
 */
export function breakJoints(text: string, room?: LineRoom): string {
  if (!room) return text;
  return text
    .split(" ")
    .map((token) => (/[_/]/.test(token) && unbreakable(token).some((piece) => textWidth(piece, room.face, room.size) > room.width) ? token.replace(/([_/])(?=.)/g, "$1\u200b") : token))
    .join(" ");
}

/** No break inside: spaces as non-breaking ones, long words without hyphens. */
function keepWhole(text: string): string {
  return wholeWords(text.replace(/ /g, "\u00a0"));
}

/** A number with the word before it ("Hörsaal 21", "S. 2"), where the two fit the line. */
const keepNumbers = (text: string, fits: (pair: string) => boolean) =>
  text.replace(/([^\s\u00a0]*\p{L}\.?) (?=([^\s\u00a0]+))/gu, (pair, word: string, number: string) =>
    /^\d/.test(number) && fits(`${word} ${number}`) ? `${word}\u00a0` : pair,
  );

/** A range held at its dash ("10:00–11:00") where it fits the line; one held already stays as it is. */
const keepRange = (text: string, fits: (range: string) => boolean) =>
  text.replace(/[^\s\u00a0\u2060]+–[^\s\u00a0\u2060]+/g, (range) => (fits(range) ? range.replace(/–/g, "\u2060–\u2060") : range));
