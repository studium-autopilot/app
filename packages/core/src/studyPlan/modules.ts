/**
 * Which chapter lists get a plan: the lists of today's semester for the modules of "Dieses Semester" (`semesterModules`: what the
 * student takes, registered for or has in their Alma timetable, plus the unfinished modules the plan places in this semester, so
 * a new student has plans from the first day). Each plan runs to the module's exam; while no exam date is published, to the
 * first day of the semester's main exam period, or — where the calendar carries no exam periods — to the end of the semester's
 * lecture period, marked estimated, so the plan has an end from the first week. Once the exam (or fallback date) is over, the
 * module has no plan.
 */
import type { ModuleCode } from "../moduleCode";
import type { StudyData } from "../study/data";
import { examOf, examSemester } from "../study/exams/exams";
import { semesterModules } from "../study/rules/semesterModules";
import { semesterDates } from "../study/semester/calendar";
import { semesterOfDate, type SemesterName } from "../study/semester/semesterName";
import type { Timetable } from "../study/timetable/sessions";
import type { IsoDate } from "../time/isoDate";
import type { ChapterList } from "./types";

export interface PlanExam {
  date: IsoDate;
  /** The exam date is estimated: by the central data, or because only the exam period or lecture end is known. */
  estimated: boolean;
}

export interface PlannedModule {
  list: ChapterList;
  exam: IsoDate;
  /** The exam date is estimated: by the central data, or because only the exam period or lecture end is known. */
  examEstimated: boolean;
}

/**
 * The exam date a study plan runs to in `semester`, or `null` once this semester's exam or fallback date has passed. A past
 * exam from an earlier semester (e.g. a failed attempt being retaken) is ignored so the current semester's fallback applies.
 */
export function planExam(
  study: StudyData,
  semester: SemesterName,
  moduleCode: ModuleCode,
  today: IsoDate,
): PlanExam | null {
  const raw = examOf(study, today, moduleCode);
  const exam = raw && raw.date < today && examSemester(raw, study.calendar) !== semester ? null : raw;
  if (exam) return exam.date < today ? null : { date: exam.date, estimated: exam.estimated };
  const mainPeriods = study.calendar.examPeriods
    .filter((p) => p.semester === semester && p.sitting === "main")
    .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const period = mainPeriods.find((p) => p.start >= today) ?? mainPeriods[0];
  const date = period?.start ?? semesterDates(study.calendar, semester).lectureEnd;
  return date < today ? null : { date, estimated: true };
}

export function plannedModules(
  study: StudyData,
  lists: readonly ChapterList[],
  today: IsoDate,
  timetable?: Pick<Timetable, "series">,
): PlannedModule[] {
  const semester = semesterOfDate(today);
  const modules = new Set(semesterModules(study, today, timetable));
  return lists.flatMap((list): PlannedModule[] => {
    if (list.semester !== semester || !modules.has(list.moduleCode)) return [];
    const exam = planExam(study, semester, list.moduleCode, today);
    if (!exam) return [];
    return [{ list, exam: exam.date, examEstimated: exam.estimated }];
  });
}
