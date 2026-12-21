/**
 * The phases of the semester in the month grid: an exam period or a time without lectures lies under the days as a band, not
 * among the dates (Philip, 22.11.: "Klausuren und Semesterferien eindeutig"). As a solid red bar the Klausurphase read as an
 * exam, and on a phone it put an exam's dot on each of its sixteen days; the Weihnachtspause read as teaching. A date is a
 * chip or a dot on its day; a phase is a band across its days, in its own row above the dates' lanes, so it takes no lane from
 * them and no dot slot.
 */
import { addDays, type IsoDate } from "@studium-autopilot/core";
import type { PhaseKind } from "../text/labels";
import { chipLines, unbreakablePieces } from "./monthLanes";
import { textWidth } from "../text/textWidth";

/** What a day lies in. One per day: an exam period wins over the lecture-free time it overlaps, as on the semester strip. */
export interface DayPhase {
  kind: PhaseKind;
  /** The band's name: the entry's title ("Weihnachtspause"), or "Vorlesungsfrei" where only the semester calendar says so. */
  label: string;
  /** Not published yet: drawn dashed, as Prüfungen draws an estimated period. */
  estimated: boolean;
}

export type PhasePiece =
  | { kind: "phase"; phase: DayPhase; from: number; span: number; continuesLeft: boolean; continuesRight: boolean }
  | { kind: "gap"; from: number; span: number };

const same = (a: DayPhase | null, b: DayPhase | null) =>
  a !== null && b !== null && a.kind === b.kind && a.label === b.label && a.estimated === b.estimated;

/**
 * One week's band row, Monday to Sunday: each run of days in the same phase one piece, open on a side where the phase goes on
 * past the week's edge; null for a week without any.
 */
export function weekPhases(monday: IsoDate, phaseOn: (day: IsoDate) => DayPhase | null): PhasePiece[] | null {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => phaseOn(addDays(monday, i)));
  if (days.every((day) => day === null)) return null;
  const pieces: PhasePiece[] = [];
  for (let c = 0; c < 7;) {
    const phase = days[c] ?? null;
    let end = c;
    while (end + 1 < 7 && (phase === null ? days[end + 1] === null : same(phase, days[end + 1] ?? null))) end++;
    const span = end - c + 1;
    if (phase === null) pieces.push({ kind: "gap", from: c, span });
    else
      pieces.push({
        kind: "phase",
        phase,
        from: c,
        span,
        continuesLeft: c === 0 && same(phase, phaseOn(addDays(monday, -1))),
        continuesRight: end === 6 && same(phase, phaseOn(addDays(monday, 7))),
      });
    c = end + 1;
  }
  return pieces;
}

/** A band's lines at most, as a chip's. */
export const BAND_LINES = 2;

/**
 * The spare a word's estimated width keeps against its room: the advances are SF Pro's, rounded, as Heute's head keeps
 * `WORD_SLACK`. A word the estimate fits with less may still not fit the drawn line.
 */
const PIECE_SLACK = 1.03;

/** The room a band's name has: `perLine` estimated letters a line, `width` points at `size` points (the label's size). */
export interface BandRoom {
  perLine: number;
  width: number;
  size: number;
}

/**
 * A band's name as its days can hold it: whole in up to two lines, each word whole or broken only where it may break, or none.
 * A name cut to its first words named nothing ("Tag" for Tag der Arbeit, "Christi" for Christi Himmelfahrt on an iPad in
 * portrait), and one word too wide for a line broke inside it ("Ostermonta" over "g", review 22.11. and 23.11.). Whether a word
 * fits is a matter of its letters' widths, not their count: "Ostermontag" is wider than eleven average letters (O, m, g), so a
 * room of eleven held the count but not the word. A band without a name still says what it is by its drawing and the legend,
 * and the selected day's head or list names it whole.
 */
export function bandLabel(name: string, room: BandRoom): { label: string; lines: number } | null {
  const lines = chipLines(name, room.perLine);
  const fits = unbreakablePieces(name).every(
    (piece) => textWidth(piece, "regular", room.size) * PIECE_SLACK <= room.width,
  );
  return lines <= BAND_LINES && fits ? { label: name, lines } : null;
}

/** A legend's band: an exam period drawn solid or dashed, the hatched time without lectures. */
export interface PhaseLegendEntry {
  kind: PhaseKind;
  estimated: boolean;
  label: string;
}

/**
 * What the legend names of the phases the month draws, in the words of Prüfungen' legend: "Prüfungsphase", and "geschätzt" for
 * a dashed one beside it, or "Prüfungsphase (geschätzt)" where every period shown is estimated; "vorlesungsfrei", and
 * "vorlesungsfrei (geschätzt)" for a dashed one, which an unpublished semester's calendar frees.
 */
export function phaseLegend(phases: readonly DayPhase[]): PhaseLegendEntry[] {
  const entries: PhaseLegendEntry[] = [];
  const shown = (kind: DayPhase["kind"], estimated: boolean) =>
    phases.some((phase) => phase.kind === kind && phase.estimated === estimated);
  const published = shown("examPeriod", false);
  if (published) entries.push({ kind: "examPeriod", estimated: false, label: "Prüfungsphase" });
  if (shown("examPeriod", true))
    entries.push({ kind: "examPeriod", estimated: true, label: published ? "geschätzt" : "Prüfungsphase (geschätzt)" });
  if (shown("lectureFree", false)) entries.push({ kind: "lectureFree", estimated: false, label: "vorlesungsfrei" });
  if (shown("lectureFree", true))
    entries.push({ kind: "lectureFree", estimated: true, label: "vorlesungsfrei (geschätzt)" });
  return entries;
}

/** The phases on the days from `first` to `last`: what a month's legend explains. */
export function phasesBetween(first: IsoDate, last: IsoDate, phaseOn: (day: IsoDate) => DayPhase | null): DayPhase[] {
  const out: DayPhase[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const phase = phaseOn(day);
    if (phase && !out.some((seen) => same(seen, phase))) out.push(phase);
  }
  return out;
}
