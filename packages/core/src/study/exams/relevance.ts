/**
 * Which events concern this student, decided at read time so a changed plan or study start applies at once. One predicate for
 * exams, deadlines, registrations and the dashboard lists; the app's calendar uses it too.
 */
import type { CourseSeries, EventState, StudyEvent } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import { CENTRAL_DEPARTMENT, inCentralDepartment } from "../catalog/department";
import { catalogModule } from "../catalog/lookup";
import { isDone, stateOf, type ModuleState } from "../plan/status";
import type { StudyProfile } from "../profile";
import { membershipSemester, type CourseMembership } from "../rules/semesterModules";
import { inPlan, orientationKind, placement, trackRules } from "../rules/track";
import type { ModuleFacts, OrientationRule, ProgrammeCatalog } from "../rules/types";
import type { ExamSitting, SemesterCalendar } from "../semester/calendar";
import { compareSemesters, nextSemester, semesterOfDate, type SemesterName } from "../semester/semesterName";
import { studyStartOf, studyTimeline, type StudyTimeline } from "../semester/studySemesters";

export interface EventData {
  catalog: ProgrammeCatalog;
  calendar: SemesterCalendar;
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

export type RelevanceData = Omit<EventData, "events" | "eventStates">;

/**
 * The semester an exam on `date` in `sitting` belongs to: its exam period's (the winter's Nachholtermin runs into April), else
 * the one of its day.
 */
export function examDateSemester(date: IsoDate, sitting: ExamSitting, calendar: SemesterCalendar): SemesterName {
  const period = calendar.examPeriods.find((p) => p.sitting === sitting && p.start <= date && date <= p.end);
  return period?.semester ?? semesterOfDate(date);
}

/** The semester a central event belongs to: an enrollment window's course semester, an exam's period's, else its day's. */
function eventSemester(event: StudyEvent, calendar: SemesterCalendar): SemesterName {
  if (event.enrollsIn) return event.enrollsIn.semester;
  if (event.category === "exam") return examDateSemester(event.start, event.resit ? "resit" : "main", calendar);
  return semesterOfDate(event.start);
}

/**
 * Relevant unless cancelled, an Orientierungsprüfung deadline of a programme without one or of another cohort (it applies only to
 * students who started in that semester), a central event about a catalog module the student doesn't take in the event's semester
 * (`takesCatalogued`), or one about a module outside the student's catalog they don't take (`takesUncatalogued`). The student's
 * own events and ILIAS deadlines (from courses the student is a member of) always are.
 */
export function isRelevantEvent(event: StudyEvent, data: RelevanceData, today: IsoDate): boolean {
  return relevantWithTimeline(event, data, today, () => buildTimeline(data, today));
}

function relevantWithTimeline(
  event: StudyEvent,
  data: RelevanceData,
  today: IsoDate,
  timeline: () => StudyTimeline,
): boolean {
  if (event.cancelled) return false;
  // Own entries and ILIAS deadlines come from the student: they wrote them or are a member of the course.
  if (event.source === "own" || event.source === "ilias") return true;
  if (
    event.orientationCohort !== undefined &&
    (!hasOrientationExam(data.catalog) || event.orientationCohort !== studyStartOf(data.profile, today))
  )
    return false;
  if (event.moduleCode === undefined) return true;
  const module = catalogModule(data.catalog, event.moduleCode);
  if (module === undefined) return takesUncatalogued(data, event.moduleCode, event.start);
  return takesCatalogued(module, event, data, timeline);
}

function buildTimeline(data: Pick<EventData, "catalog" | "calendar" | "profile">, today: IsoDate): StudyTimeline {
  return studyTimeline(
    data.profile,
    data.calendar,
    today,
    trackRules(data.catalog, data.profile.track).regularStudySemesters,
  );
}

/**
 * A central event of a catalog module concerns the student in its semester when:
 * - they are actively taking, registered for, or retaking (`failed`) the module;
 * - they passed or had it recognised in that semester (keeps written exams and exam reviews; future exams stay hidden by
 *   `notStudentsExam`) or on a later attempt (`attempt > 1`, whose `plannedSemester` may still be the first try's);
 * - their own courses (Alma timetable, ILIAS courses/groups, or Alma enrollment windows) show they take it in that semester
 *   (not before `studyStart`), even for an elective or a module taken earlier/later than the model plan;
 * - it is in their plan (`inPlan`) and placed in that semester (or unscheduled, `placement === null`, such as a planned focus
 *   module without a semester yet). Compulsory modules placed in another semester (e.g. 3rd-semester J200/B250/B220 for a
 *   1st-semester student, or 1st-semester B110 for a 3rd-semester student) are another cohort's and stay out.
 */
function takesCatalogued(
  module: ModuleFacts,
  event: StudyEvent,
  data: RelevanceData,
  timeline: () => StudyTimeline,
): boolean {
  const state = stateOf(data.modules, module.code);
  if (state?.status === "running" || state?.status === "registered" || state?.status === "failed") return true;
  const semester = eventSemester(event, data.calendar);
  if (takesCourseIn(data, module.code, semester)) return true;
  if (state && isDone(state.status)) {
    if ((state.attempt ?? 1) > 1) return true;
    const placed = placement(data.catalog, timeline(), module, state, data.profile.track);
    return placed === null || placed.semester === semester;
  }
  if (!inPlan(data.catalog, module, state, data.profile.track)) return false;
  const placed = placement(data.catalog, timeline(), module, state, data.profile.track);
  return placed === null || placed.semester === semester;
}

/**
 * The central data's Orientierungsprüfung deadline is the Fachbereich's: it concerns a programme of the department whose
 * regulations have one, in any of its tracks rather than the student's (IE's Triple Degree has one the catalog can't express, its
 * `unchecked`, and its deadline is the same). Another department's Orientierungsprüfung has its own rules and dates.
 */
/**
 * Whether the student sits the central department's Orientierungsprüfung, whose dates the central data carry: a programme of the
 * department with one, or in a degree made of parts a part of the department with one. Module deadlines (`moduleDeadline`) are no
 * Orientierungsprüfung, so its dates never attach to them, nor to another department's part.
 */
function hasOrientationExam(catalog: ProgrammeCatalog): boolean {
  const exam = (rule: OrientationRule | undefined) => rule !== undefined && orientationKind(rule) === "orientationExam";
  const parts = catalog.composition?.parts;
  return Object.values(catalog.rules).some((rules) =>
    parts && rules.parts
      ? rules.parts.some((part, index) => exam(part.orientation) && parts[index]?.department === CENTRAL_DEPARTMENT)
      : inCentralDepartment(catalog) && exam(rules.orientation),
  );
}

type TakingData = Pick<EventData, "profile" | "modules" | "courseWindows" | "almaSeries" | "memberships">;

/** Whether the student's Alma timetable, ILIAS courses/groups or Alma course windows place them in `code` for `semester`. */
export function takesCourseIn(
  data: Pick<EventData, "profile" | "courseWindows" | "almaSeries" | "memberships">,
  code: ModuleCode,
  semester: SemesterName,
): boolean {
  const start = data.profile.studyStart;
  const counts = (of: SemesterName | null): boolean =>
    of === semester && (start === null || compareSemesters(of, start) >= 0);
  if (
    (data.courseWindows ?? []).some(
      (window) => window.moduleCode === code && counts(window.enrollsIn?.semester ?? window.course?.semester ?? null),
    )
  ) {
    return true;
  }
  if ((data.almaSeries ?? []).some((series) => series.moduleCode === code && counts(series.semester))) return true;
  return (data.memberships ?? []).some(
    (membership) => membership.moduleCode === code && counts(membershipSemester(membership)),
  );
}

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
  return (data.memberships ?? []).some(
    (membership) => membership.moduleCode === code && counts(membershipSemester(membership)),
  );
}

export function eventStateOf(states: readonly EventState[], eventId: string): EventState | undefined {
  return states.find((state) => state.eventId === eventId);
}

/** Relevant and not hidden by the student; an exam the student explicitly ticked stays for written-exam history (`doneInEarlierSemester`). */
export function visibleEvents(data: EventData, today: IsoDate): StudyEvent[] {
  let cached: StudyTimeline | undefined;
  const timeline = () => (cached ??= buildTimeline(data, today));
  return data.events.filter((event) => {
    const state = eventStateOf(data.eventStates, event.id);
    if (state?.hidden) return false;
    if (!event.cancelled && event.category === "exam" && state?.done) return true;
    return relevantWithTimeline(event, data, today, timeline);
  });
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
