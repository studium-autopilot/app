/**
 * The phases of the semester a calendar draws as the ground of its days: an exam period or a time without lectures is where a
 * date stands, not a date (Philip, 22.11.: "Klausuren und Semesterferien eindeutig"). As a solid red bar the Klausurphase read
 * as an exam, and the Weihnachtspause as teaching.
 */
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
 * The names of a month's cell, which the phase's first two days share: whole on the first where it fits, else the short name
 * there and "(geschätzt)" beside the second, so an estimate never reads as published.
 */
export function phaseNames(phase: DayPhase, fits: (text: string) => boolean): readonly [string, string] {
  const whole = phaseName(phase);
  if (fits(whole)) return [whole, ""];
  const name = phaseName({ ...phase, estimated: false });
  const short = phase.kind === "examPeriod" && !fits(name) ? "Prüfungen" : name;
  return [short, phase.estimated ? "(geschätzt)" : ""];
}
