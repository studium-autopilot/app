/**
 * Which chapter lists get a plan: the lists of today's semester for the modules of "Dieses Semester" (`semesterModules`: what the
 * student takes, registered for or has in their Alma timetable, plus the unfinished modules the plan places in this semester, so
 * a new student has plans from the first day). Each plan runs to the module's exam; while no exam date is published, to the
 * first day of the semester's main exam period, or — where the calendar carries no exam periods — to the end of the semester's
 * lecture period, marked estimated, so the plan has an end from the first week. Once the exam (or fallback date) is over, the
 * module has no plan.
 */
import type { StudyData } from "../study/data";
import { examOf } from "../study/exams/exams";
import { semesterModules } from "../study/rules/semesterModules";
import { semesterDates } from "../study/semester/calendar";
import { semesterOfDate } from "../study/semester/semesterName";
import type { Timetable } from "../study/timetable/sessions";
import type { IsoDate } from "../time/isoDate";
import type { ChapterList } from "./types";

export interface PlannedModule {
  list: ChapterList;
  exam: IsoDate;
  /** The exam date is estimated: by the central data, or because only the exam period or lecture end is known. */
  examEstimated: boolean;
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
    const exam = examOf(study, today, list.moduleCode);
    const period = study.calendar.examPeriods.find((p) => p.semester === semester && p.sitting === "main");
    const date = exam?.date ?? period?.start ?? semesterDates(study.calendar, semester).lectureEnd;
    if (date < today) return [];
    return [{ list, exam: date, examEstimated: exam ? exam.estimated : true }];
  });
}
