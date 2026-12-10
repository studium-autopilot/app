/**
 * Which events concern this student, decided at read time so a changed plan or study start applies at once. One predicate for
 * exams, deadlines, registrations and the dashboard lists; the app's calendar uses it too.
 */
import type { CourseSeries, EventState, StudyEvent } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import { catalogModule } from "../catalog/lookup";
import { stateOf, type ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import { membershipSemester, type CourseMembership } from "../rules/semesterModules";
import { inPlan } from "../rules/track";
import type { ProgrammeCatalog } from "../rules/types";
import { compareSemesters, nextSemester, semesterOfDate, type SemesterName } from "../semester/semesterName";
import { studyStartOf } from "../semester/studySemesters";

export interface EventData {
  catalog: ProgrammeCatalog;
  profile: StudyProfile;
  modules: readonly ModuleState[];
  events: readonly StudyEvent[];
  eventStates: readonly EventState[];
  /**
   * Alma's enrollment windows of the student's courses (`courseRegistrationEvents`, which decided they concern the student): only
   * registrations (`registrations`), never dates in the lists, the calendar or the widgets, where a course's title alone read
   * like a deadline of its own.
   */
  courseWindows?: readonly StudyEvent[];
  /** The series of the student's Alma timetable: every course they put into it, registered or only bookmarked, window or none. */
  almaSeries?: readonly CourseSeries[];
  /** The student's ILIAS courses and groups with a module (`semesterModules`); absent where the app has none (demo, tests). */
  memberships?: readonly CourseMembership[];
}

/**
 * Relevant unless cancelled, an Orientierungsprüfung deadline of a programme without one or of another cohort (it applies only to
 * students who started in that semester), a central event about a catalog module outside the student's plan, or one about a
 * module outside the student's catalog they don't take (`takesUncatalogued`). The student's own events and ILIAS deadlines (from
 * courses the student is a member of) always are.
 */
export function isRelevantEvent(event: StudyEvent, data: Omit<EventData, "events" | "eventStates">, today: IsoDate): boolean {
  if (event.cancelled) return false;
  // Own entries and ILIAS deadlines come from the student: they wrote them or are a member of the course.
  if (event.source === "own" || event.source === "ilias") return true;
  if (event.orientationCohort !== undefined && (!hasOrientationExam(data.catalog) || event.orientationCohort !== studyStartOf(data.profile, today))) return false;
  if (event.moduleCode === undefined) return true;
  const module = catalogModule(data.catalog, event.moduleCode);
  if (module === undefined) return takesUncatalogued(data, event.moduleCode, event.start);
  return inPlan(data.catalog, module, stateOf(data.modules, module.code), data.profile.track);
}

/**
 * The programme's regulations have an Orientierungsprüfung, in any of its tracks rather than the student's: IE's Triple Degree has
 * one the catalog can't express (its `unchecked`), and its deadline is the same.
 */
function hasOrientationExam(catalog: ProgrammeCatalog): boolean {
  return Object.values(catalog.rules).some((rules) => rules.orientation !== undefined);
}

type TakingData = Pick<EventData, "profile" | "modules" | "courseWindows" | "almaSeries" | "memberships">;

/**
 * The central data carry every programme's dates, so a module the student's catalog doesn't have is usually another programme's:
 * a Bachelor student saw every Master exam and window. It is theirs only where the student's own data show they take it: a status
 * kept from a programme they changed from (any status but `open`, as `inPlan` reads one; the app gives a module outside the
 * catalog no status), Alma's enrollment window of their course of it (`courseWindows`), or a course of it in their Alma timetable
 * or among their ILIAS courses and groups. Masters with Bachelor conditions and M.Ed. electives take such modules, mostly through
 * courses without a window. A course counts for dates of its own semester and the ones next to it (a winter module's resit in
 * April, a window for the next semester opening in March). A course of a semester before the student's study start never
 * counts: a Master student's Bachelor courses, still in Alma or ILIAS, would bring back the module's dates in their first
 * semester. With no study start entered, only the semester rule applies.
 */
function takesUncatalogued(data: TakingData, code: ModuleCode, date: IsoDate): boolean {
  const state = stateOf(data.modules, code);
  if (state !== undefined && state.status !== "open") return true;
  if ((data.courseWindows ?? []).some((window) => window.moduleCode === code)) return true;
  const semester = semesterOfDate(date);
  const start = data.profile.studyStart;
  // The neighbours first: they also make sure `of` is a semester name before it is compared.
  const counts = (of: SemesterName | null): boolean =>
    of !== null &&
    (of === nextSemester(semester, -1) || of === semester || of === nextSemester(semester)) &&
    (start === null || compareSemesters(of, start) >= 0);
  if ((data.almaSeries ?? []).some((series) => series.moduleCode === code && counts(series.semester))) return true;
  return (data.memberships ?? []).some((membership) => membership.moduleCode === code && counts(membershipSemester(membership)));
}

export function eventStateOf(states: readonly EventState[], eventId: string): EventState | undefined {
  return states.find((state) => state.eventId === eventId);
}

/** Relevant and not hidden by the student. */
export function visibleEvents(data: EventData, today: IsoDate): StudyEvent[] {
  return data.events.filter((event) => !eventStateOf(data.eventStates, event.id)?.hidden && isRelevantEvent(event, data, today));
}

/** Last day of an event (multi-day events end on `end`). */
export function lastDay(event: StudyEvent): IsoDate {
  return event.end !== undefined && event.end > event.start ? event.end : event.start;
}

/** Order by day, then time (untimed first, as a whole-day item), then title. */
export function compareByTime(
  a: { date: IsoDate; minute?: number | undefined; title: string },
  b: { date: IsoDate; minute?: number | undefined; title: string },
): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const am = a.minute ?? -1;
  const bm = b.minute ?? -1;
  if (am !== bm) return am - bm;
  return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
}
