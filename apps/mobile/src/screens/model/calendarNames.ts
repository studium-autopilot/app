/**
 * The names of the semester calendar's breaks and days off: as the university publishes them, else by kind, which is all an
 * estimate of an unpublished semester has (`estimateSemester`). An estimated Weihnachtspause called "Vorlesungsfrei" read as the
 * weeks between two semesters. Null for a kind without a name of its own ("other").
 */
import type { BreakKind, DayOff, DayOffKind, LectureBreak } from "@studium-autopilot/core";

const BREAKS: Readonly<Record<BreakKind, string | null>> = {
  christmas: "Weihnachtspause",
  whitsun: "Pfingstpause",
  other: null,
};

const DAYS_OFF: Readonly<Record<DayOffKind, string | null>> = {
  allSaints: "Allerheiligen",
  reformationDay: "Reformationstag",
  goodFriday: "Karfreitag",
  easterMonday: "Ostermontag",
  labourDay: "Tag der Arbeit",
  ascension: "Christi Himmelfahrt",
  corpusChristi: "Fronleichnam",
  other: null,
};

export function breakName(pause: LectureBreak): string | null {
  return pause.name ?? BREAKS[pause.kind];
}

export function dayOffName(day: DayOff): string | null {
  return day.name ?? DAYS_OFF[day.kind];
}
