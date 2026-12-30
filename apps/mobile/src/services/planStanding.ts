/**
 * What the plan knows of the student this semester: whether "Wo stehst du?" is still open, whether the ticks are too old to trust,
 * and which modules have no chapters to plan with (`planView.ts`).
 */
import {
  catalogModule,
  planExam,
  semesterModules,
  toBerlin,
  type ChapterKey,
  type ChapterList,
  type IsoDate,
  type ModuleCode,
  type PlanSettings,
  type SemesterName,
  type StudyData,
  type Timetable,
} from "@studium-autopilot/core";
import type { TickRow } from "../data/userRepo";
import { hasExam } from "../screens/study/studyModel";

/** A module that needs a plan and has no chapters yet. */
export interface UnplannedModule {
  moduleCode: ModuleCode;
  exam: IsoDate;
  examEstimated: boolean;
}

/** Ten days without a tick while chapters are overdue: about one and a half study weeks nobody told the plan about. */
export const STALE_DAYS = 10;

/** Whether a chapter was ticked, or "Wo stehst du?" answered, on `day` or later. */
export const tickedSince = (ticks: readonly TickRow[], answered: number | undefined, day: IsoDate): boolean =>
  [...ticks.map((t) => t.effectiveAt), answered ?? 0].some((ms) => toBerlin(ms).date >= day);

/**
 * "Wo stehst du?" once per semester: until the student answered it or ticked a chapter of the semester themselves. An
 * assistant's ticks are part of the answer it is helping with, so they leave it open.
 */
export function setupOpen(
  settings: PlanSettings,
  lists: readonly ChapterList[],
  ticks: readonly TickRow[],
  semester: SemesterName,
): SemesterName | null {
  if (settings.start?.semester === semester) return null;
  const own = new Set<ChapterKey>(ticks.filter((t) => t.done && t.origin === "student").map((t) => t.key));
  const ticked = lists.some(
    (l) => l.semester === semester && l.chapters.some((c) => own.has(c.key) || c.parts.some((p) => own.has(p.key))),
  );
  return ticked ? null : semester;
}

/** This semester's modules that count toward the degree, have an exam still ahead and no plan. */
export function unplanned(
  study: StudyData,
  timetable: Timetable,
  modules: readonly { moduleCode: ModuleCode }[],
  semester: SemesterName,
  today: IsoDate,
): UnplannedModule[] {
  return semesterModules(study, today, timetable).flatMap((moduleCode): UnplannedModule[] => {
    const module = catalogModule(study.catalog, moduleCode);
    if (!module?.ects || !hasExam(study.catalog, module) || modules.some((m) => m.moduleCode === moduleCode)) return [];
    const exam = planExam(study, semester, moduleCode, today);
    return exam ? [{ moduleCode, exam: exam.date, examEstimated: exam.estimated }] : [];
  });
}
