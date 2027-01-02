/** Which modules make up the semester of today ("Dieses Semester"). */
import type { ModuleCode } from "../../moduleCode";
import { addDays, daysBetween, type IsoDate } from "../../time/isoDate";
import type { StudyData } from "../data";
import { isDone, stateOf } from "../plan/status";
import { semesterOfDate, type SemesterName } from "../semester/semesterName";
import { studyTimeline } from "../semester/studySemesters";
import type { Timetable } from "../timetable/sessions";
import { inPlan, placedSemesters, trackRules } from "./track";

/** A course or group the student is a member of on ILIAS, with its module; when it runs, as far as ILIAS says. */
export interface CourseMembership {
  moduleCode: ModuleCode;
  /** The semester its title (a group: also its heading) names ("WS26/27"), else null. */
  semester: SemesterName | null;
  /** Its "Veranstaltungszeitraum", where ILIAS lists one. */
  period: { start: IsoDate; end: IsoDate } | null;
}

/**
 * The semester a membership belongs to: the one its title names, else the one the middle of its period falls in (a course of
 * 12.10.–30.04. is a winter course that keeps its page open for the resit). Neither: unknown, since students stay members of
 * old courses.
 */
export function membershipSemester(membership: CourseMembership): SemesterName | null {
  if (membership.semester) return membership.semester;
  const { period } = membership;
  return period ? semesterOfDate(addDays(period.start, Math.floor(daysBetween(period.start, period.end) / 2))) : null;
}

/**
 * Modules the student takes or registered for, the unfinished modules of the plan placed in the semester of today (before the
 * study start: the first one), the courses of the student's own Alma timetable this semester (registered or only bookmarked,
 * "vorgemerkt": either way the student chose them), and the ILIAS courses and groups of this semester. Those say what the
 * student attends even without a status. Done modules never. Sorted by code.
 */
export function semesterModules(
  data: Pick<StudyData, "catalog" | "calendar" | "profile" | "modules" | "memberships">,
  today: IsoDate,
  timetable: Pick<Timetable, "series"> = { series: [] },
): ModuleCode[] {
  const { catalog, profile } = data;
  const timeline = studyTimeline(
    profile,
    data.calendar,
    today,
    trackRules(catalog, profile.track).regularStudySemesters,
  );
  const current = timeline.current.semester.name;
  const booked = new Set(
    timetable.series.filter((s) => s.source === "alma" && s.semester === current).map((s) => s.moduleCode),
  );
  for (const membership of data.memberships ?? [])
    if (membershipSemester(membership) === current) booked.add(membership.moduleCode);
  return catalog.modules
    .filter((module) => {
      const state = stateOf(data.modules, module.code);
      if (state && isDone(state.status)) return false;
      if (state?.status === "running" || state?.status === "registered" || booked.has(module.code)) return true;
      return (
        inPlan(catalog, module, state, profile.track) &&
        placedSemesters(catalog, timeline, module, state, profile.track).includes(current)
      );
    })
    .map((module) => module.code)
    .sort();
}
