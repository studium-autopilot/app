/**
 * A course's enrollment window from Alma (`courseRegistrationEvents`) on the date sheets, in the words of the exam rows:
 * "Anmeldung bis Fr 21.11., 12:00" while open, "Anmeldung ab Mo 01.02." while it's coming, nothing once it's over.
 */
import {
  compareText,
  eventStateOf,
  phaseOf,
  registrations,
  titleKey,
  type CourseKind,
  type CourseSeries,
  type EventState,
  type IsoDate,
  type ModuleCode,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { distance, endsSoon, shortDate, time } from "../../ui/text";

/** A course as the sheets know it: a timetable series, or a course with parallel groups (then without title and group). */
export interface CourseRef {
  semester: string;
  moduleCode?: ModuleCode;
  kind: CourseKind;
  title?: string;
  group?: string;
  source?: CourseSeries["source"];
}

/**
 * Alma's windows of one course (`StudyData.courseWindows`): a group's own where it has some, else the course's. A central course
 * has its title, so two courses of one kind in a module (B321's two lectures) never show each other's; an Alma timetable may
 * spell a course otherwise, so one whose title matches none gets the module's.
 */
export function enrollmentEvents(windows: readonly StudyEvent[], course: CourseRef): StudyEvent[] {
  const ofKind = windows.filter(
    (e) =>
      e.course !== undefined &&
      e.course.semester === course.semester &&
      e.course.kind === course.kind &&
      e.moduleCode === course.moduleCode,
  );
  const titled =
    course.title === undefined ? ofKind : ofKind.filter((e) => titleKey(e.title) === titleKey(course.title ?? ""));
  const pool = titled.length || course.source !== "alma" ? titled : ofKind;
  const own = pool.filter((e) => e.course?.group !== undefined && e.course.group === course.group);
  return own.length ? own : pool.filter((e) => e.course?.group === undefined);
}

export interface EnrollmentLine {
  event: StudyEvent;
  /** "Anmeldung bis Fr 21.11., 12:00", "Anmeldung ab Mo 01.02." */
  text: string;
  /** "in 5 Tagen" to the end of an open window, to the start of a coming one. */
  distance: string;
  /** Where to register: "Alma". */
  place: string | null;
  /** An open window closing within a week: amber, as in Anmeldungen. */
  soon: boolean;
  /** The student is in, as Anmeldungen says it (`Registration.registered`: ticked off, or one row with their ILIAS group). */
  registered: boolean;
}

const FAR: IsoDate = "2099-12-31";

/** The windows whose row in Anmeldungen says "angemeldet", by event id: the sheets say the same. */
export function registeredWindows(study: StudyData, today: IsoDate): ReadonlySet<string> {
  return new Set(registrations(study, today, { horizon: FAR }).flatMap((r) => (r.registered ? r.eventIds : [])));
}

/** The open window closing last, else the next one to open; none while every window is over or hidden. */
export function enrollmentLine(
  windows: readonly StudyEvent[],
  states: readonly EventState[],
  registered: ReadonlySet<string>,
  today: IsoDate,
): EnrollmentLine | null {
  const shown = windows.filter((e) => e.registration !== undefined && !eventStateOf(states, e.id)?.hidden);
  const phase = (e: StudyEvent) => (e.registration ? phaseOf(e, today) : "closed");
  const open = shown
    .filter((e) => phase(e) === "open")
    .sort((a, b) => compareText(b.registration?.until ?? "", a.registration?.until ?? ""))[0];
  const next = shown
    .filter((e) => phase(e) === "upcoming")
    .sort((a, b) => compareText(a.registration?.from ?? "", b.registration?.from ?? ""))[0];
  const event = open ?? next;
  const window = event?.registration;
  if (!event || !window) return null;
  const at = (day: IsoDate, minute: number | undefined) =>
    `${shortDate(day, today)}${minute !== undefined ? `, ${time(minute)}` : ""}`;
  const isIn = registered.has(event.id);
  const place = event.place ?? null;
  if (open && window.until !== undefined)
    return {
      event,
      text: `Anmeldung bis ${at(window.until, window.untilMinute)}`,
      distance: distance(window.until, today),
      place,
      soon: !isIn && endsSoon(window.until, today),
      registered: isIn,
    };
  if (window.from === undefined) return null;
  return {
    event,
    text: `Anmeldung ab ${at(window.from, window.fromMinute)}`,
    distance: distance(window.from, today),
    place,
    soon: false,
    registered: isIn,
  };
}
