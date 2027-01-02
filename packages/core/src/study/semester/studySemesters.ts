/**
 * The student's semesters from the study start: each with its study semester (Fachsemester) number, leave semesters
 * (Urlaubssemester) without one. Leave semesters are no study semesters (ZIO § 14 (4) S. 3), so every deadline counted in
 * study semesters (Orientierungsprüfung, the FS-9 limit) moves with them. The first semester can't be a leave semester
 * (ZIO § 14 (1) S. 5); a leave entry for it is ignored.
 */
import type { IsoDate } from "../../time/isoDate";
import type { StudyProfile } from "../profile";
import { semesterDates, type SemesterCalendar, type SemesterDates } from "./calendar";
import { compareSemesters, nextSemester, semesterOfDate, type SemesterName } from "./semesterName";

export interface StudySemester {
  semester: SemesterDates;
  /** 1-based Fachsemester; null for a leave semester. */
  studySemester: number | null;
  leave: boolean;
}

export interface StudyTimeline {
  semesters: readonly StudySemester[];
  /** The semester containing today; before the start the first, after the list the last. */
  current: StudySemester;
  beforeStart: boolean;
  /** No study start entered: the semester of today counts as the first. */
  studyStartAssumed: boolean;
}

/** A century: every study start a student can have, and a stop for wrong input or a pace of a few ECTS. */
const MAX_ENTRIES = 200;

export function studyStartOf(profile: StudyProfile, today: IsoDate): SemesterName {
  return profile.studyStart ?? semesterOfDate(today);
}

function isLeave(leave: StudyProfile["leaveSemesters"], start: SemesterName, name: SemesterName): boolean {
  return compareSemesters(name, start) > 0 && leave.includes(name);
}

/**
 * Semesters from the study start up to the regular study period (6) or, for longer studies, up to the semester of today.
 */
export function studyTimeline(
  profile: StudyProfile,
  calendar: SemesterCalendar,
  today: IsoDate,
  regularStudySemesters: number,
): StudyTimeline {
  const start = studyStartOf(profile, today);
  const semesters: StudySemester[] = [];
  let count = 0;
  let name = start;
  for (let i = 0; i < MAX_ENTRIES; i++) {
    const leave = isLeave(profile.leaveSemesters, start, name);
    if (!leave) count++;
    const dates = semesterDates(calendar, name);
    semesters.push({ semester: dates, studySemester: leave ? null : count, leave });
    if (count >= regularStudySemesters && dates.end >= today) break;
    name = nextSemester(name);
  }
  const first = semesters[0] as StudySemester;
  const beforeStart = today < first.semester.start;
  const current =
    semesters.find((s) => s.semester.start <= today && today <= s.semester.end) ??
    (beforeStart ? first : (semesters[semesters.length - 1] as StudySemester));
  return { semesters, current, beforeStart, studyStartAssumed: profile.studyStart === null };
}

/**
 * The study semester a semester is or would be, also beyond the timeline (a module planned for FS 7): the semesters from the
 * start up to it without leave semesters, so a leave semester has the number of the one before. Null before the start.
 */
export function studySemesterNumber(profile: StudyProfile, today: IsoDate, name: SemesterName): number | null {
  const start = studyStartOf(profile, today);
  if (compareSemesters(name, start) < 0) return null;
  let count = 0;
  let current = start;
  for (let i = 0; i < MAX_ENTRIES && compareSemesters(current, name) <= 0; i++) {
    if (!isLeave(profile.leaveSemesters, start, current)) count++;
    current = nextSemester(current);
  }
  return count;
}

/** The name of the n-th study semester after a start, leave semesters skipped. */
export function nthSemesterName(start: SemesterName, leave: StudyProfile["leaveSemesters"], n: number): SemesterName {
  let name = start;
  let count = 1;
  for (let i = 0; count < n && i < MAX_ENTRIES; i++) {
    name = nextSemester(name);
    if (!isLeave(leave, start, name)) count++;
  }
  return name;
}

/** The n-th study semester (leave semesters skipped), also beyond the timeline, e.g. FS 9 for the final deadline. */
export function nthStudySemester(
  profile: StudyProfile,
  calendar: SemesterCalendar,
  today: IsoDate,
  n: number,
): SemesterDates {
  return semesterDates(calendar, nthSemesterName(studyStartOf(profile, today), profile.leaveSemesters, n));
}
