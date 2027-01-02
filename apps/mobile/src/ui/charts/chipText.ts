/**
 * The text of a month chip and of a band: which form of a name stands in its room on two lines, by the letters' widths, so no
 * word is cut (`MonthGrid`).
 */
import { textWidth } from "../text/textWidth";
import { breakAfterCode, syllables, typeset, typesetWords } from "../text/typeset";
import type { MonthEntry } from "./monthLanes";

const SOFT_HYPHEN = String.fromCharCode(0xad);

/** A word's pieces between the places a line may break inside it: after a hyphen, and at a soft hyphen (drawn as "-"). */
function pieces(word: string): { text: string; hyphen: boolean }[] {
  const out: { text: string; hyphen: boolean }[] = [];
  let current = "";
  for (const char of word) {
    if (char === SOFT_HYPHEN) {
      out.push({ text: current, hyphen: true });
      current = "";
      continue;
    }
    current += char;
    if (char === "-") {
      out.push({ text: current, hyphen: false });
      current = "";
    }
  }
  out.push({ text: current, hyphen: false });
  return out.filter((piece) => piece.text);
}

/** The room a label has on a line: `width` points for letters of `size` points. */
export interface LineRoom {
  width: number;
  size: number;
}

/**
 * The spare a line's estimated width keeps against its room: the advances are SF Pro's, rounded, as Heute's head keeps
 * `WORD_SLACK`. A word the estimate fits with less may still not fit the drawn line.
 */
const LINE_SLACK = 1.03;

const fitsLine = (text: string, room: LineRoom) => textWidth(text, "regular", room.size) * LINE_SLACK <= room.width;

/**
 * The lines `text` takes in `room`, broken as iOS breaks the app's text (`Txt` sets it with `typeset`): between words, after a
 * hyphen ("First-" / "Generation-Academic"), and at the soft hyphens of long words ("Au-" / "ßereuropäischer"), which take a "-"
 * at the line's end. By the letters' widths, not their count: "Lerngruppe" is wider than ten average letters.
 */
export function chipLines(text: string, room: LineRoom): number {
  return text.split("\n").reduce((sum, line) => sum + wrapped(line, room), 0);
}

function wrapped(text: string, room: LineRoom): number {
  let lines = 1;
  let line = "";
  for (const word of typeset(text).split(" ").filter(Boolean)) {
    let gap = line ? " " : "";
    for (const piece of pieces(word)) {
      if (line && !fitsLine(line + gap + piece.text + (piece.hyphen ? "-" : ""), room)) {
        lines++;
        line = gap = "";
      }
      line += gap + piece.text;
      gap = "";
    }
  }
  return lines;
}

/** Whether `text` stands in `room` on at most `lines` lines, each word whole or broken only where it may break. */
export function linesHold(text: string, room: LineRoom, lines: number): boolean {
  return unbreakablePieces(text).every((piece) => fitsLine(piece, room)) && chipLines(text, room) <= lines;
}

/**
 * The pieces of `text` a line can't break, as `chipLines` sets it: each word, or its part up to a hyphen or a soft hyphen, with
 * the "-" a soft hyphen draws at the line's end. A line narrower than one of them breaks inside a word.
 */
export function unbreakablePieces(text: string): string[] {
  return typesetWords(text)
    .flatMap(pieces)
    .map((piece) => piece.text + (piece.hyphen ? "-" : ""));
}

/** Words a chip's text cut to its leading words may not end on. */
const DANGLING = new Set([
  "der",
  "die",
  "das",
  "den",
  "dem",
  "des",
  "ein",
  "eine",
  "und",
  "oder",
  "mit",
  "für",
  "fürs",
  "von",
  "vom",
  "im",
  "in",
  "am",
  "an",
  "zum",
  "zur",
  "als",
  "auf",
  "aus",
  "nach",
  "vor",
  "bei",
  "über",
  "zu",
  "um",
  "ans",
  "ins",
  "beim",
  "bis",
  "ab",
  "unter",
  "ohne",
  "dr.",
  "prof.",
  "of",
  "the",
  "and",
  "for",
  "to",
]);

/** A deadline's leading word, which its frame already says: "Anmeldefrist Unternehmensbesichtigung TRIQBRIQ". */
const DEADLINE_WORD =
  /^(?:Anmeldefrist|Anmeldeschluss|Bewerbungsfrist|Bewerbungsschluss|Belegfrist|Anmeldung|Bewerbung)\s+(?:für\s+|zur\s+|zum\s+)?(?=\S)/;

const wordCount = (text: string) => text.split(" ").filter(Boolean).length;

/**
 * A quoted title's parts: the name before it where that has two words or more ("Vortrag des College of Fellows" of "… „Algorithmen
 * …“"), else the quoted title itself ("„Mastering the Art …“" of "Workshop „Mastering the Art …“"), which says more than
 * "Workshop".
 */
function quoteForm(text: string): string | null {
  const at = text.indexOf(" „");
  if (at <= 0) return null;
  const head = text.slice(0, at).trim();
  if (wordCount(head) >= 2) return head;
  const end = text.indexOf("“", at);
  return end > at ? text.slice(at + 1, end + 1) : null;
}

/**
 * Leading words without what can't end a name: a word like "und", an open quote, a colon or a dash, a number ("dem 2."), and
 * a word whose number was cut off ("WS" of "WS 2026/27").
 */
function trimmed(words: readonly string[], next: string | undefined): string[] {
  const kept = [...words];
  const open = kept.findIndex((word) => word.includes("„") && !word.includes("“"));
  if (open >= 0) kept.splice(open);
  if (open < 0 && next !== undefined && /^\d/.test(next)) kept.pop();
  const ends = (word: string) => DANGLING.has(word.toLowerCase()) || /^[–—-]$/.test(word) || /^\d/.test(word);
  while (kept.length && ends(kept[kept.length - 1] ?? "")) kept.pop();
  const last = kept.length - 1;
  if (last >= 0) kept[last] = (kept[last] ?? "").replace(/[:,;]$/, "");
  return kept;
}

/**
 * A chip's text in at most two lines (`fits`), never cut with "…" (Philip, 11.11.), so the day's list under the month stays on
 * an iPad's first screen (orchestrator, 12.11.): the whole label with its time; the short name (`MonthEntry.short`) with it;
 * each without the time (the day's list has it); a deadline's name without "Anmeldefrist" and its kin, which the frame says;
 * the name before a quoted title, or the quoted title (`quoteForm`), with and without the time; the name with its module code on
 * a line of its own ("B180" / "Hausaufgabe 2"), which it otherwise never leaves; last the leading whole words that fit, never
 * ending on an open quote or a word like "und", or the first of them broken at its syllables ("Rück-" / "meldung"). The day's
 * list and the event give the whole title.
 */
export function chipText(
  entry: Pick<MonthEntry, "label" | "short" | "kind" | "code">,
  time: string | null,
  fits: (text: string) => boolean,
): string {
  const timed = (text: string) => (time ? `${time} ${text}` : text);
  const name = entry.short ?? entry.label;
  const bare = entry.kind === "deadline" ? name.replace(DEADLINE_WORD, "") : name;
  const quoted = quoteForm(bare);
  const forms = [
    timed(entry.label),
    timed(name),
    entry.label,
    name,
    timed(bare),
    bare,
    ...(quoted ? [timed(quoted), quoted] : []),
    ...(entry.code && bare.startsWith(`${entry.code} `) ? [bare.slice(entry.code.length + 1)] : []),
    breakAfterCode(name),
    breakAfterCode(bare),
  ];
  const found = forms.find(fits);
  if (found !== undefined) return found;
  const words = bare.split(" ").filter(Boolean);
  const coded = breakAfterCode(words.slice(0, 2).join(" "));
  for (let n = words.length - 1; n >= 1; n--) {
    const kept = trimmed(words.slice(0, n), words[n]);
    const lead = kept.join(" ");
    const leads = [lead, breakAfterCode(lead)];
    // A module code alone says little: with the word after it, even one whose number is cut off.
    if (kept.length === 1 && coded.includes("\n")) leads.unshift(coded);
    const form = leads.find((text) => text && fits(text));
    if (form) return form;
  }
  const first = words[0] ?? bare;
  return fits(first) ? first : syllables(first).join(SOFT_HYPHEN);
}
