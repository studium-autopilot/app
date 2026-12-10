/** Everything the study rules read, as plain rows. Functions take the slice they need; the app keeps one of these per refresh. */
import type { StudyEvent } from "../events/types";
import type { EventData } from "./exams/relevance";
import type { OwnCourse } from "./rules/ects";
import type { SemesterCalendar } from "./semester/calendar";

export interface StudyData extends EventData {
  calendar: SemesterCalendar;
  /** Courses the student entered for the track's `own` blocks (SQ courses, languages, credits from abroad). */
  courses: readonly OwnCourse[];
  /**
   * Every weekday's date of the sheets for one weekday's groups (`forGroups`), as the student follows them, before `forMyGroups`
   * kept their group's in `events`: what a tick switched off clears too, so no tick stays on a date the lists leave out.
   */
  groupDates?: readonly StudyEvent[];
}
