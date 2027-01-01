/**
 * The phases of the semester a calendar draws as the ground of its days: an exam period or a time without lectures is where a
 * date stands, not a date (Philip, 22.11.: "Klausuren und Semesterferien eindeutig"). As a solid red bar the Klausurphase read
 * as an exam, and the Weihnachtspause as teaching.
 */
import type { IsoDate } from "@studium-autopilot/core";
import { EVENT_KIND_LABEL, type PhaseKind } from "../text/labels";

/** What a day lies in. One per day: an exam period wins over the lecture-free time it overlaps, as on the semester strip. */
export interface DayPhase {
  kind: PhaseKind;
  /** The entry's title ("Weihnachtspause"), or "Vorlesungsfrei" where only the semester calendar says so. */
  label: string;
  /** Not published yet: its name says so. */
  estimated: boolean;
}

/** The name on the phase's first day: "Prüfungsphase", "Weihnachtspause", "Prüfungsphase (geschätzt)". */
export function phaseName({ kind, label, estimated }: DayPhase): string {
  const name = kind === "examPeriod" ? EVENT_KIND_LABEL.examPeriod : label;
  return estimated ? `${name} (geschätzt)` : name;
}

/**
 * The name shared by a phase's first two days with room for it: whole on the first where it fits, else the short name there and
 * "(geschätzt)" beside the second, so an estimate never reads as published. `alone`: there is no second day; the word then goes
 * before the name, whose end a narrow cell may cut.
 */
export function phaseNames(phase: DayPhase, fits: (text: string) => boolean, alone = false): readonly [string, string] {
  const whole = phaseName(phase);
  if (fits(whole)) return [whole, ""];
  const name = phaseName({ ...phase, estimated: false });
  const short = phase.kind === "examPeriod" && !fits(name) ? "Prüfungen" : name;
  if (!phase.estimated) return [short, ""];
  return alone ? [`gesch. ${short}`, ""] : [short, "(geschätzt)"];
}

/** Estimated days beside published ones of the same name are two: one name for both took the published word for the estimate. */
const samePhase = (a: DayPhase, b: DayPhase | null) =>
  b !== null && a.kind === b.kind && a.label === b.label && a.estimated === b.estimated;

/**
 * Which of `days` (a week, a month's sheet) writes what of the phases they lie in. `free`: the day has room for a name; an exam
 * on the phase's first day took it, and the whole phase stood unnamed.
 */
export function phaseNameDays(
  days: readonly IsoDate[],
  phaseOn: (day: IsoDate) => DayPhase | null,
  fits: (text: string) => boolean,
  free: (day: IsoDate) => boolean = () => true,
): ReadonlyMap<IsoDate, string> {
  const names = new Map<IsoDate, string>();
  let run: IsoDate[] = [];
  days.forEach((day, i) => {
    const phase = phaseOn(day);
    if (!phase) return;
    run.push(day);
    const next = days[i + 1];
    if (next !== undefined && samePhase(phase, phaseOn(next))) return;
    const [first, second] = run.filter(free);
    const [name, rest] = phaseNames(phase, fits, second === undefined);
    if (first !== undefined) names.set(first, name);
    if (second !== undefined && rest) names.set(second, rest);
    run = [];
  });
  return names;
}
