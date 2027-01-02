/**
 * Which dates remind the student by a notification: only what they must do or attend (Philip, 22.11.: "only relevant
 * notifications … everything that's mandatory for the user", not "random Frist Ende of a study sign up"). Everything else the
 * student sees stays on the screens (Termine, Anmeldungen, Heute) and never rings, whichever groups they follow.
 */
import type { StudyEvent } from "../../events/types";
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import { catalogModule } from "../catalog/lookup";
import type { StudyData } from "../data";
import { isDone, stateOf } from "../plan/status";
import { inPlan, placement, trackRules } from "../rules/track";
import { semesterOfDate, type SemesterName } from "../semester/semesterName";
import { studyTimeline } from "../semester/studySemesters";
import { examSemester, type Exam } from "./exams";
import { takesCourseIn } from "./relevance";

type ReminderData = Pick<
  StudyData,
  "catalog" | "calendar" | "profile" | "modules" | "memberships" | "almaSeries" | "courseWindows"
>;

/**
 * Mandatory: the student's own entries, the deadlines of their ILIAS courses (submissions, peer feedback), Alma's enrollment
 * windows of courses they take (`course`), and central dates marked Pflicht (`required`) that aren't voluntary. A central date of
 * another topic (career, scholarships, courses of the library or the language centre, sport) or a voluntary one is an offer.
 */
export function isMandatory(event: StudyEvent): boolean {
  if (event.source === "own" || event.source === "ilias" || event.course !== undefined) return true;
  if (event.optional) return false;
  // An exam or a deadline whose `thema` is missing (or one the reader doesn't know) still counts: a slip in the data must not
  // silence a Klausur, nor take a Rückmeldung off Heute and Termine's "Pflicht".
  return (
    event.topic === "required" ||
    (event.topic === undefined && (event.category === "exam" || event.category === "deadline"))
  );
}

/**
 * The student takes a module in `semester`, the rule the timetable uses for courses (`takesCourse`): they registered for it, are
 * taking it or failed it (the retake), their own Alma timetable, ILIAS courses/groups or Alma windows place them in it for
 * `semester` (`takesCourseIn`, including a winter resit in April once the summer semester has started), or the study rules place
 * it in that semester. A module of the plan placed in another semester is another cohort's: a third-semester student who never
 * entered the first semester's grades doesn't write its exams or hand in its sheets again. A module the catalog doesn't know counts.
 */
function takesModuleIn(data: ReminderData, code: ModuleCode, semester: SemesterName, today: IsoDate): boolean {
  const module = catalogModule(data.catalog, code);
  if (!module) return true;
  const state = stateOf(data.modules, module.code);
  if (state?.status === "registered" || state?.status === "running" || state?.status === "failed") return true;
  if (state && isDone(state.status)) return false;
  if (takesCourseIn(data, module.code, semester)) return true;
  if (!inPlan(data.catalog, module, state, data.profile.track)) return false;
  const timeline = studyTimeline(
    data.profile,
    data.calendar,
    today,
    trackRules(data.catalog, data.profile.track).regularStudySemesters,
  );
  return placement(data.catalog, timeline, module, state, data.profile.track)?.semester === semester;
}

/** A state exam's dates were picked for the student (`StudyEvent.semester`); passed, they remind of nothing. */
function passed(data: ReminderData, code: ModuleCode): boolean {
  const state = stateOf(data.modules, code);
  return state !== undefined && isDone(state.status);
}

/**
 * A mandatory deadline or window that concerns the student now: a central one of a module only while they take that module in
 * the date's semester (an enrollment's in the semester it enrolls for). Own entries, ILIAS's (the student is in the course) and
 * Alma's windows of their courses (`courseRegistrationEvents` decided that) always do.
 */
export function remindsStudent(event: StudyEvent, data: ReminderData, today: IsoDate): boolean {
  if (!isMandatory(event)) return false;
  if (event.source !== "central" || event.course !== undefined || event.moduleCode === undefined) return true;
  if (event.semester !== undefined) return !passed(data, event.moduleCode);
  return takesModuleIn(data, event.moduleCode, event.enrollsIn?.semester ?? semesterOfDate(event.start), today);
}

/** An exam the student writes: mandatory, and theirs by their entry or registration, or of a module they take in its semester. */
export function writesExam(exam: Exam, data: ReminderData, today: IsoDate): boolean {
  if (!isMandatory(exam.event)) return false;
  if (exam.event.source === "own" || exam.event.alma || exam.moduleCode === undefined) return true;
  if (exam.event.semester !== undefined) return !passed(data, exam.moduleCode);
  return takesModuleIn(data, exam.moduleCode, examSemester(exam, data.calendar), today);
}
