/**
 * Where the month grid draws its entries in one week: a period (Orientierungswochen, a Klausurphase) as one bar across its days,
 * a single date as a chip in its day, each in a lane, as Apple's and Google's calendars do. Periods take the lanes first, so a
 * bar stays straight across the week; the singles fill what is left of their day. A day with more than fits shows "+n" in its
 * last lane instead, and a bar crossing that lane is cut there.
 */
import { addDays, mondayOf, type IsoDate } from "@studium-autopilot/core";
import type { ChipKind } from "./EventChip";
import { typeset, typesetWords } from "../text/typeset";

export interface MonthEntry {
  id: string;
  kind: ChipKind;
  label: string;
  /** A shorter form of `label` (the name without its subtitle), for a cell too narrow for `label` in two lines (`chipText`). */
  short?: string;
  first: IsoDate;
  /** The last day; a period when after `first`. */
  last: IsoDate;
  /** Start time of a single date, for the chip where the cell is wide. */
  minute?: number;
}

export type LanePiece =
  | { kind: "entry"; entry: MonthEntry; from: number; span: number; continuesLeft: boolean; continuesRight: boolean }
  | { kind: "more"; from: number; count: number }
  | { kind: "gap"; from: number; span: number };

export interface WeekLanes {
  /** `lanes` rows, each covering the seven columns from Monday. */
  rows: LanePiece[][];
}

const ORDER: Readonly<Record<ChipKind, number>> = { exam: 0, deadline: 1, uni: 2, event: 3 };

const isPeriod = (entry: MonthEntry) => entry.last > entry.first;

/** Lays out one week (`monday` and the six days after it) in at most `lanes` lanes. */
export function weekLanes(monday: IsoDate, entries: readonly MonthEntry[], lanes: number): WeekLanes {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
  const sunday = days[6] ?? monday;
  const column = (day: IsoDate) => days.indexOf(day);
  const placed: { entry: MonthEntry; from: number; to: number; lane: number }[] = [];
  const taken: boolean[][] = [];
  const free = (lane: number, from: number, to: number) => {
    for (let c = from; c <= to; c++) if (taken[lane]?.[c]) return false;
    return true;
  };
  const place = (entry: MonthEntry, from: number, to: number) => {
    let lane = 0;
    while (!free(lane, from, to)) lane++;
    const row = (taken[lane] ??= []);
    for (let c = from; c <= to; c++) row[c] = true;
    placed.push({ entry, from, to, lane });
  };

  const periods = entries
    .filter((e) => isPeriod(e) && e.first <= sunday && e.last >= monday)
    .map((entry) => ({
      entry,
      from: entry.first < monday ? 0 : column(entry.first),
      to: entry.last > sunday ? 6 : column(entry.last),
    }))
    .sort(
      (a, b) =>
        a.from - b.from ||
        b.to - b.from - (a.to - a.from) ||
        ORDER[a.entry.kind] - ORDER[b.entry.kind] ||
        compare(a.entry.label, b.entry.label),
    );
  for (const p of periods) place(p.entry, p.from, p.to);
  const singles = entries
    .filter((e) => !isPeriod(e) && column(e.first) >= 0)
    .sort(
      (a, b) =>
        compare(a.first, b.first) ||
        ORDER[a.kind] - ORDER[b.kind] ||
        (a.minute ?? -1) - (b.minute ?? -1) ||
        compare(a.label, b.label),
    );
  for (const s of singles) place(s, column(s.first), column(s.first));

  // A day with anything below the last lane shows "+n" there, counting the last lane's entry too.
  const more = days.map((_, c) =>
    placed.some((p) => p.lane >= lanes && p.from <= c && c <= p.to)
      ? placed.filter((p) => p.lane >= lanes - 1 && p.from <= c && c <= p.to).length
      : 0,
  );

  const rows: LanePiece[][] = [];
  for (let lane = 0; lane < lanes; lane++) {
    const cells: (MonthEntry | "more" | null)[] = days.map((_, c) => {
      if (lane === lanes - 1 && (more[c] ?? 0) > 0) return "more";
      return placed.find((p) => p.lane === lane && p.from <= c && c <= p.to)?.entry ?? null;
    });
    const row: LanePiece[] = [];
    for (let c = 0; c < 7;) {
      const cell = cells[c] ?? null;
      let end = c;
      while (end + 1 < 7 && cell !== "more" && cells[end + 1] === cell) end++;
      if (cell === "more") row.push({ kind: "more", from: c, count: more[c] ?? 0 });
      else if (cell === null) row.push({ kind: "gap", from: c, span: end - c + 1 });
      else {
        const firstDay = days[c] ?? monday;
        const lastDay = days[end] ?? sunday;
        row.push({
          kind: "entry",
          entry: cell,
          from: c,
          span: end - c + 1,
          continuesLeft: cell.first < firstDay,
          continuesRight: cell.last > lastDay,
        });
      }
      c = end + 1;
    }
    rows.push(row);
  }
  return { rows };
}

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

/**
 * The lines `text` takes at `perLine` letters, broken as iOS breaks the app's text (`Txt` sets it with `typeset`): between
 * words, after a hyphen ("First-" / "Generation-Academic"), and at the soft hyphens of long words ("Au-" / "ßereuropäischer"),
 * which take a "-" at the line's end. Only an estimate of the letters' widths, so it chooses between whole forms of a label.
 */
export function chipLines(text: string, perLine: number): number {
  let lines = 1;
  let used = 0;
  for (const word of typeset(text).split(" ").filter(Boolean)) {
    let rest = pieces(word);
    while (rest.length) {
      const gap = used > 0 ? 1 : 0;
      let take = 0;
      let width = 0;
      for (let i = 0; i < rest.length; i++) {
        const piece = rest[i] ?? { text: "", hyphen: false };
        const end = i === rest.length - 1 ? 0 : piece.hyphen ? 1 : 0;
        if (used + gap + width + piece.text.length + end > perLine) break;
        width += piece.text.length;
        take = i + 1;
      }
      if (take === rest.length) {
        used += gap + width;
        break;
      }
      if (take > 0 || used > 0) {
        // What fits ends this line; the rest starts the next.
        rest = rest.slice(take);
        lines++;
        used = 0;
        continue;
      }
      // A piece longer than a line: iOS breaks it where the line ends.
      const long = rest[0]?.text.length ?? 0;
      lines += Math.ceil(long / perLine) - 1;
      used = long - (Math.ceil(long / perLine) - 1) * perLine;
      rest = rest.slice(1);
    }
  }
  return lines;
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
 * the name before a quoted title, or the quoted title (`quoteForm`), with and without the time; last the leading whole words
 * that fit, never ending on an open quote or a word like "und". The day's list and the event give the whole title.
 */
export function chipText(
  entry: Pick<MonthEntry, "label" | "short" | "kind">,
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
  ];
  const found = forms.find(fits);
  if (found !== undefined) return found;
  const words = bare.split(" ").filter(Boolean);
  for (let n = words.length - 1; n >= 1; n--) {
    const kept = trimmed(words.slice(0, n), words[n]);
    if (kept.length && fits(kept.join(" "))) return kept.join(" ");
  }
  return words[0] ?? bare;
}

/** A week's sizes in points as the month grid draws them. */
export interface WeekSizes {
  /** The day's number above the lanes. */
  top: number;
  /** A line of a chip's text. */
  line: number;
  /** What a chip adds to its lines: padding and frame. */
  chipPad: number;
  /** The gap under every lane. */
  gap: number;
  /** Under the last lane. */
  bottom: number;
  /** A quiet week's height. */
  minHeight: number;
}

/**
 * A week's height as the grid draws it: the day's number, then each lane up to the last with something in it, as tall as its
 * tallest chip (`linesOf`; "+n" one line) with the gap under it; at least `minHeight`.
 */
export function weekHeight(
  rows: readonly LanePiece[][],
  linesOf: (piece: Extract<LanePiece, { kind: "entry" }>) => number,
  sizes: WeekSizes,
): number {
  const used = rows.reduce((n, row, i) => (row.some((piece) => piece.kind !== "gap") ? i + 1 : n), 0);
  let height = sizes.top + sizes.bottom;
  for (const row of rows.slice(0, used)) {
    const lines = Math.max(1, ...row.map((piece) => (piece.kind === "entry" ? linesOf(piece) : 1)));
    height += lines * sizes.line + sizes.chipPad + sizes.gap;
  }
  return Math.max(sizes.minHeight, height);
}

/** Lanes of an iPad's week: three as Obsidian drew them, two where three would push the day's list off the first screen. */
export const MOST_LANES = 3;
export const FEWEST_LANES = 2;

/**
 * How many lanes the month's weeks get (orchestrator, 12.11.): three, as in Obsidian, where the month drawn with three
 * (`monthHeight`, the busy weeks deciding) fits `available`, the height its weeks may take while the selected day's line and
 * its first rows stay on the first screen; else two, a fuller day's rest behind "+n", which opens the day on a tap. Philip may
 * overrule it.
 */
export function laneCount(monthHeight: (lanes: number) => number, available: number): number {
  return monthHeight(MOST_LANES) <= available ? MOST_LANES : FEWEST_LANES;
}

/** The Mondays of a month's grid: from the week of the 1st, four to six weeks, as far as the month's days reach. */
export function monthWeeks(year: number, month: number): IsoDate[] {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const weeks: IsoDate[] = [];
  for (let monday = mondayOf(first); weeks.length < 6; monday = addDays(monday, 7)) {
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));
    if (weeks.length >= 4 && !days.some((day) => day.slice(0, 7) === first.slice(0, 7))) break;
    weeks.push(monday);
  }
  return weeks;
}

/** The kinds of the entries on any day from `first` to `last`, each once, exams first: what a month's legend names. */
export function kindsBetween(first: IsoDate, last: IsoDate, entries: readonly MonthEntry[]): ChipKind[] {
  const kinds = new Set(entries.filter((e) => e.first <= last && e.last >= first).map((e) => e.kind));
  return [...kinds].sort((a, b) => ORDER[a] - ORDER[b]);
}

/** The kinds on a day, each once, the most important first: a phone's month draws them as dots, too narrow for titles. */
export function kindsOn(day: IsoDate, entries: readonly MonthEntry[]): ChipKind[] {
  const kinds = new Set(entries.filter((e) => e.first <= day && day <= e.last).map((e) => e.kind));
  return [...kinds].sort((a, b) => ORDER[a] - ORDER[b]);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
