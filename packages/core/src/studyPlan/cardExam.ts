/**
 * The exam a module's flashcards lead to, from the same dates as Prüfungen (the central list, Alma, ILIAS and the student's own):
 * the next one still open; while none is published and the module is one of this semester's that ends in an exam and not in a
 * Hausarbeit, the start of the exam period, marked estimated (`planExam`). `over`: the exam has been written or the module is passed, so its cards may rest. Null where nothing is
 * known, and for a module planned for a later semester, whose exam this time is another cohort's.
 */
import type { ModuleCode } from "../moduleCode";
import { catalogModule } from "../study/catalog/lookup";
import type { StudyData } from "../study/data";
import { examOf } from "../study/exams/exams";
import { isDone, stateOf } from "../study/plan/status";
import { examForm } from "../study/regulations/examDates";
import { compareSemesters, semesterOfDate } from "../study/semester/semesterName";
import { addDays, type IsoDate } from "../time/isoDate";
import { planExam } from "./modules";

export type CardExam =
  | { over: false; date: IsoDate; estimated: boolean }
  /** `date`: the exam written, null when none is known (a recognised module). */
  | { over: true; date: IsoDate | null };

/** An exam written longer ago says nothing about today's cards: they are learnt for something else. */
const OVER_DAYS = 120;

export function cardExam(
  study: StudyData,
  moduleCode: ModuleCode,
  today: IsoDate,
  thisSemester: ReadonlySet<ModuleCode>,
): CardExam | null {
  const state = stateOf(study.modules, moduleCode);
  const semester = semesterOfDate(today);
  const exam = examOf(study, today, moduleCode);
  const recent = exam !== null && exam.date <= today && exam.date >= addDays(today, -OVER_DAYS);
  if (state && isDone(state.status))
    return recent || !exam ? { over: true, date: exam?.estimated ? null : (exam?.date ?? null) } : null;
  if (state?.plannedSemester !== undefined && compareSemesters(state.plannedSemester, semester) > 0) return null;
  if (exam?.open) return { over: false, date: exam.date, estimated: exam.estimated };
  // An estimated day that passed is no exam written, unless the student ticked it: nothing is known then, neither that it is over
  // nor when it is. One ticked before its day is behind the student too, on a day the app doesn't know.
  const written = exam !== null && (exam.done || !exam.estimated);
  if (recent && written && state?.status !== "failed") return { over: true, date: exam.date };
  if (exam?.done && exam.date > today) return null;
  // In doubt none: a day that never comes would only press the student for new cards.
  const examinable = examForm(catalogModule(study.catalog, moduleCode)?.assessment ?? "") !== "other";
  const period = examinable && thisSemester.has(moduleCode) ? planExam(study, semester, moduleCode, today) : null;
  return period && { over: false, ...period };
}
