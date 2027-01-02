/** What Prüfungen lists. */
import {
  catalogModule,
  doneInEarlierSemester,
  examOverview,
  moduleProcedureOf,
  partProcedures,
  examSemester,
  examsInChosenSitting,
  retakeDeadline,
  semesterDates,
  semesterOfDate,
  stateOf,
  type Exam,
  type ExamOverview,
  type IsoDate,
  type ModuleCode,
  type PartProcedure,
  type SemesterName,
  type StudyData,
} from "@studium-autopilot/core";
import { examSeason, type ExamSeason } from "../../ui/charts/pure";
import { awaitsExam } from "../model/planElsewhere";
import { examResults, type ExamResult } from "./examState";
import { examPath } from "../model/events";

export interface ExamsModel {
  overview: ExamOverview;
  /** The season timeline; null with nothing ahead. */
  season: ExamSeason | null;
  /**
   * Exams of this semester in the chosen sitting that took place, other than those in a shown exam period (its card has them).
   * The other sitting's date passing is no exam written: it is a muted pin in its period's card. Nor is the date of a module done
   * in an earlier semester (`doneInEarlierSemester`).
   */
  past: readonly Exam[];
  /** The result a written exam of this semester carries, by event id. */
  results: ReadonlyMap<string, ExamResult>;
  /**
   * The exam rules of the student's programme, one per distinct general part its parts follow (a degree made of parts may have
   * two), each with the parts under it; empty for a programme without them.
   */
  procedures: readonly PartProcedure[];
  /**
   * The latest semester of a retake, by module: a module failed in an exam written this semester that the student counts as the
   * first attempt (no attempt entered, or the 1st). A later attempt's deadline counts from the first failure, which the app
   * doesn't know, so it stays out.
   */
  retakeBy: ReadonlyMap<ModuleCode, SemesterName>;
}

export function examsModel(study: StudyData, today: IsoDate): ExamsModel {
  const semester = semesterDates(study.calendar, semesterOfDate(today));
  const all = examOverview(study, today);
  const awaits = (code: ModuleCode) => {
    const module = catalogModule(study.catalog, code);
    return !module || awaitsExam(study.catalog, study.profile.track, module);
  };
  const overview = { ...all, dateToFollow: all.dateToFollow.filter(awaits) };
  const inPeriods = new Set(overview.periods.flatMap((p) => p.exams.map((e) => e.event.id)));
  const written = examsInChosenSitting(study, today).filter(
    (e) => e.date < today && e.date >= semester.start && !e.interimTest && !doneInEarlierSemester(e, study),
  );
  const results = examResults(written);
  const retakeBy = new Map<ModuleCode, SemesterName>();
  for (const exam of written) {
    const code = exam.moduleCode;
    if (!code || results.get(exam.event.id) !== "failed" || (stateOf(study.modules, code)?.attempt ?? 1) > 1) continue;
    // The module's part's rules: in a degree made of parts each part has its own general part.
    const rules = moduleProcedureOf(study.catalog, code);
    const latest = rules && retakeDeadline(rules, examSemester(exam, study.calendar));
    if (latest) retakeBy.set(code, latest);
  }
  return {
    overview,
    season: examSeason(overview, today, results),
    past: written.filter((e) => !inPeriods.has(e.event.id)),
    results,
    procedures: partProcedures(study.catalog),
    retakeBy,
  };
}

/** Whether Prüfungen lists the event as an exam row (Demnächst, a period's card, Vergangen), where its details open. */
export function listsExam(model: ExamsModel, eventId: string): boolean {
  const { overview, past } = model;
  return [overview.outsidePeriods, ...overview.periods.map((p) => p.exams), past].some((exams) =>
    exams.some((e) => e.event.id === eventId),
  );
}

/**
 * Where a link to an exam leads: its row on Prüfungen where the page lists it, else its event page. Heute's next exam can lie
 * past the last exam period or be one Prüfungen leaves out, and a link to a row the page never draws showed no exam.
 */
export type ExamLink = { kind: "row"; path: string } | { kind: "page"; id: string };

export function examLink(model: ExamsModel, eventId: string): ExamLink {
  return listsExam(model, eventId) ? { kind: "row", path: examPath(eventId) } : { kind: "page", id: eventId };
}
