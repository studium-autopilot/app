/**
 * What Termine lists: every date (`calendarEvents`) and every registration window on its own days (Philip, 23.12.: "The page
 * disappears, and its registrations move into the 'Läuft' group in Termine"), and which of them the switch "Pflicht" keeps.
 */
import {
  examFrom,
  isMandatory,
  lastDay,
  notStudentsExam,
  registrations,
  visibleEvents,
  type IsoDate,
  type Registration,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { isOptional, openEnded, registrationTitle } from "../model/events";
import { isPhase } from "./dayPhases";

/**
 * Module teaching lives in the week grid and on the module, not here. Neither does the sign-up window of an ILIAS group the
 * student is in: it says "you are in Gruppe 4", not a date. As a period it lay across
 * every week of the month and stood in every day's list until April (iPhone, 11.11.). Nor an exam that is not the student's,
 * by Prüfungen' rule (`notStudentsExam`): one ahead of a module passed or recognised (17.11.: Prüfungen left it out, Termine
 * listed it), another cohort's of a module done in an earlier semester (16.11.: Sa 06.02.27 listed "Klausur B110 BWL" of a
 * module passed in WS 2025/26). Each exam event is judged on its own: `allExams` keeps one per module and day and none over
 * several days, so a second one that day and a multi-day one stayed (17.11.).
 */
export function calendarEvents(study: StudyData, today: IsoDate): StudyEvent[] {
  const notStudents = (event: StudyEvent) =>
    event.category === "exam" && notStudentsExam(examFrom(event, study, today), study, today);
  return visibleEvents(study, today).filter(
    (event) =>
      (event.category !== "teaching" || event.moduleCode === undefined) &&
      !event.registration?.registered &&
      !notStudents(event),
  );
}

/** A date as Termine lists it: an event, or a registration window (`window`) as a date of its own from its opening to its closing day. */
export interface CalendarDate extends StudyEvent {
  window?: Registration;
}

/** A talk and its registration are two dates with one event id. */
export function dateKey(date: CalendarDate): string {
  return date.window ? `${date.id}:anmeldung` : date.id;
}

const EVER: IsoDate = "0000-01-01";
const FAR: IsoDate = "9999-12-31";

/**
 * The events and the windows of `registrations`, one row per window: its deadline entry gives way to it, a talk stays on its own
 * day beside it, and Alma's windows of the student's courses, which are no events, join here. Without a row that only says the
 * student is in an ILIAS group (`ownIliasGroup`).
 */
export function calendarDates(study: StudyData, today: IsoDate): CalendarDate[] {
  const windows = registrations(study, today, { horizon: FAR, closedSince: EVER }).filter((r) => !ownIliasGroup(r));
  const inRows = new Set(windows.flatMap((r) => r.eventIds));
  return [
    ...calendarEvents(study, today).filter((event) => event.category !== "deadline" || !inRows.has(event.id)),
    ...windows.map(windowDate),
  ];
}

/**
 * The sign-up window of an ILIAS group the student is in, and nothing else: ILIAS lists a group's dates only to its members, so
 * the student sees the window of their own group and of no other, one tutorial group among several (Philip, 05.12.: "Entweder
 * alle oder keine"). It asks nothing of them, and their group stays in the week, the group sheet and the module's ILIAS folders.
 * A row merged with another source's window (Alma's of the course) is that window, which the student needs, and stays.
 */
function ownIliasGroup(r: Registration): boolean {
  return r.eventIds.length === 1 && r.event.source === "ilias" && r.event.registration?.registered === true;
}

function windowDate(window: Registration): CalendarDate {
  const { startMinute: _start, endMinute: _end, end: _last, course: _course, place: _place, ...event } = window.event;
  const { from, fromMinute, until, untilMinute, closes, place } = window;
  const start = from ?? closes ?? event.start;
  const opens = from !== undefined ? fromMinute : untilMinute;
  return {
    ...event,
    title: registrationTitle(window.event),
    category: "deadline",
    optional: isOptional(window.event),
    start,
    ...(opens !== undefined ? { startMinute: opens } : {}),
    ...(closes !== undefined && closes > start ? { end: closes } : {}),
    ...(closes !== undefined && untilMinute !== undefined ? { endMinute: untilMinute } : {}),
    ...(place !== undefined ? { place } : {}),
    registration: {
      ...event.registration,
      ...(from !== undefined ? { from } : {}),
      ...((until ?? closes) !== undefined ? { until: until ?? closes } : {}),
    } as NonNullable<StudyEvent["registration"]>,
    window,
  };
}

/** What "Pflicht" shows: what the student must do or attend, by the notifications' rule (`isMandatory`), and the semester's phases. */
export function isRequired(date: CalendarDate): boolean {
  return isPhase(date) || isMandatory(date.window?.event ?? date);
}

/** How many optional dates "Pflicht" keeps out of the page's lists: open ones, coming ones and the semester's past ones. */
export function hiddenCount(dates: readonly CalendarDate[], semesterStart: IsoDate): number {
  return dates.filter(
    (date) =>
      !isRequired(date) && (lastDay(date) >= semesterStart || (date.window?.phase === "open" && !openEnded(date))),
  ).length;
}
