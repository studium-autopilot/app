/**
 * Which phase of the semester each day of Termine's month lies in (`ui/monthPhases`): an exam period from its entry in the
 * central data, a time without lectures from a lecture-free entry ("Weihnachtspause") or else from the semester calendar
 * (`lectureFreeDays`, "Allerheiligen"), which also knows the weeks between two lecture periods that no entry covers
 * (07.02. – 11.04.2027).
 */
import {
  lastDay,
  lectureFreeDays,
  type IsoDate,
  type LectureFreeDay,
  type SemesterCalendar,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { DayPhase } from "../../ui/charts/pure";
import { eventKindOf, isPhaseKind } from "../../ui/text";
import { breakName, dayOffName } from "../model/calendarNames";
import { eventTitle } from "../model/events";

/** The band of the weeks between two lecture periods, which neither an entry nor the calendar names. */
const LECTURE_FREE = "Vorlesungsfrei";

/** An exam period or a lecture-free entry: drawn under the days, never ticked off, never a chip or a dot. */
export function isPhase(event: StudyEvent): boolean {
  return isPhaseKind(eventKindOf(event));
}

export interface DayPhases {
  /** What the month draws under a day: an exam period wins over the lecture-free time it lies in, as on the semester strip. */
  phaseOn(day: IsoDate): DayPhase | null;
  /** Whether the day has no lectures, whatever else it is. */
  lectureFree(day: IsoDate): DayPhase | null;
}

/** The break's or the day off's name, an estimated one's by its kind ("Weihnachtspause"). */
const calendarName = (free: LectureFreeDay) =>
  (free.break && breakName(free.break)) ?? (free.dayOff && dayOffName(free.dayOff)) ?? null;

export function dayPhases(events: readonly StudyEvent[], calendar: SemesterCalendar): DayPhases {
  const periods = events.filter((event) => eventKindOf(event) === "examPeriod");
  const breaks = events.filter((event) => eventKindOf(event) === "lectureFree");
  const free = lectureFreeDays(calendar);
  const covering = (list: readonly StudyEvent[], day: IsoDate) =>
    list.find((event) => event.start <= day && day <= lastDay(event));
  const named = (event: StudyEvent, kind: DayPhase["kind"]): DayPhase => ({
    kind,
    label: eventTitle(event),
    estimated: event.estimated,
  });
  const lectureFree = (day: IsoDate): DayPhase | null => {
    const entry = covering(breaks, day);
    if (entry) return named(entry, "lectureFree");
    const fromCalendar = free(day);
    return fromCalendar
      ? { kind: "lectureFree", label: calendarName(fromCalendar) ?? LECTURE_FREE, estimated: fromCalendar.estimated }
      : null;
  };
  return {
    phaseOn: (day) => {
      const period = covering(periods, day);
      return period ? named(period, "examPeriod") : lectureFree(day);
    },
    lectureFree,
  };
}

/**
 * What the selected day's head adds about lectures where the day has none and no row under the head names its break already
 * ("Weihnachtspause"): the name only the semester calendar gives it ("Ostermontag", an estimated "Pfingstpause"), else
 * "vorlesungsfrei" for a day of the weeks between two lecture periods, also under an exam period; "(geschätzt)" where only an
 * unpublished semester's calendar frees it. A band too narrow for its name and a phone's rail name it nowhere else (review 22.11.).
 */
export function lectureFreeWord(day: IsoDate, listed: readonly StudyEvent[], phases: DayPhases): string | null {
  const free = phases.lectureFree(day);
  if (!free || listed.some((event) => eventKindOf(event) === "lectureFree")) return null;
  const word = free.label === LECTURE_FREE ? "vorlesungsfrei" : free.label;
  return free.estimated ? `${word} (geschätzt)` : word;
}
