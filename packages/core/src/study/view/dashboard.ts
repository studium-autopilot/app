/**
 * Data for the "Heute" tiles, as numbers and enums; the app writes the sentences. Every figure comes from the same functions the
 * other screens use (deadlines, upcomingExams, ectsSummary, overallGrade, weekPosition).
 */
import { daysBetween, type IsoDate } from "../../time/isoDate";
import { deadlines, type Deadline } from "../exams/deadlines";
import { upcomingExams, type Exam } from "../exams/exams";
import { isMandatory } from "../exams/reminders";
import type { StudyData } from "../data";
import { ectsSummary, type EctsSummary } from "../rules/ects";
import { overallGrade, type OverallGrade } from "../rules/grade";
import { targetOn } from "../rules/gradeScale";
import { trackRules } from "../rules/track";
import { studyTimeline } from "../semester/studySemesters";
import { weekPosition, type WeekPosition } from "../semester/weeks";

export interface DashboardTiles {
  /** The next deadline that matters for the degree; optional offers (studies, career, courses …) stay in the Fristen list only. */
  nextDeadline: (Deadline & { daysUntil: number }) | null;
  /** The next exam day: every exam on it. */
  nextExams: readonly Exam[];
  /** Where today lies in the current semester: lecture week, break, exam period, before or after the lectures. */
  week: WeekPosition;
  /** Null in a leave semester. */
  studySemester: number | null;
  /** Share of the semester period behind us, 0–100; 0 before the study start. */
  progress: number;
  ects: EctsSummary;
  grade: OverallGrade;
  targetGrade: number | null;
}

/**
 * At first glance, Heute and the widgets show the next deadline a student can't skip, never an optional offer (Philip,
 * 09.11.2026): the rule of the notifications and of Termine's "Pflicht".
 */
export const matters = (deadline: Deadline) => isMandatory(deadline.event);

export function dashboardTiles(data: StudyData, today: IsoDate): DashboardTiles {
  const timeline = studyTimeline(
    data.profile,
    data.calendar,
    today,
    trackRules(data.catalog, data.profile.track).regularStudySemesters,
  );
  const semester = timeline.current.semester;
  const span = Math.max(1, daysBetween(semester.start, semester.end));
  const progress = Math.max(0, Math.min(100, Math.round((daysBetween(semester.start, today) / span) * 100)));
  const deadline = deadlines(data, today).find(matters);
  return {
    nextDeadline: deadline ? { ...deadline, daysUntil: daysBetween(today, deadline.keyDate) } : null,
    nextExams: upcomingExams(data, today, 1),
    week: weekPosition(data.calendar, today, semester.name),
    studySemester: timeline.current.studySemester,
    progress: timeline.beforeStart ? 0 : progress,
    ects: ectsSummary(data, today),
    grade: overallGrade(data.catalog, data.modules, data.profile.track, data.courses),
    targetGrade: targetOn(data.catalog.grades, data.profile.targetGrade) ?? null,
  };
}
