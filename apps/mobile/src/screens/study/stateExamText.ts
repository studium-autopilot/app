/**
 * What the app says of a state exam (M1, Z1): how many of the proofs it asks for are ticked, and the next step, by the student's own
 * entries. Never that somebody is admitted: the Landesprüfungsamt decides that. Pure.
 */
import {
  moduleShortName,
  stateOf,
  type IsoDate,
  type ProgrammeCatalog,
  type StateExamStatus,
  type StudyData,
} from "@studium-autopilot/core";
import { fullDate, joinParts, markValue } from "../../ui/text";

export const ADMISSION_NOTE = "App-Zählung. Über die Zulassung entscheidet das Landesprüfungsamt.";

/** "15 / 18 Nachweise" */
export function proofsText({ required, missing }: Pick<StateExamStatus, "required" | "missing">): string {
  return `${required.length - missing.length} / ${required.length} Nachweise`;
}

export interface StateExamLine {
  name: string;
  /** What comes next: "Antrag bis 10.06.2028"; once it is over "bestanden · 2,5". */
  next: string;
  /** The semester the university's ordinance names, where the exam isn't passed yet. */
  latest?: string;
  tone: "good" | "warn" | "muted";
}

export function stateExamLine(
  study: Pick<StudyData, "catalog" | "modules">,
  exams: readonly StateExamStatus[],
  index: number,
  today: IsoDate,
): StateExamLine | null {
  const exam = exams[index];
  if (!exam) return null;
  const state = stateOf(study.modules, exam.module);
  const before = exams[index - 1];
  const name = moduleShortName(study.catalog, exam.module);
  const latest =
    exam.latest && !exam.latest.met
      ? {
          latest: `${exam.latest.applied ? "Antrag nach der Studienordnung" : "nach der Studienordnung"} spätestens ${fullDate(exam.latest.date)}`,
        }
      : {};
  if (exam.passed) {
    const grade = state?.grade === undefined ? null : markValue(state.grade, study.catalog.grades);
    return { name, next: joinParts("bestanden", grade), tone: "good" };
  }
  if (state?.status === "failed")
    return {
      name,
      next: "nicht bestanden: Zur Wiederholung lädt dich das Landesprüfungsamt",
      ...latest,
      tone: "warn",
    };
  if (state?.status === "registered" || state?.status === "running")
    return { name, next: "angemeldet", ...latest, tone: "muted" };
  if (exam.applyBy === undefined)
    return { name, next: before ? `nach dem ${nameOf(study.catalog, before)}` : "offen", ...latest, tone: "muted" };
  const over = exam.applyBy < today;
  return {
    name,
    next: over ? `Antragsfrist war der ${fullDate(exam.applyBy)}` : `Antrag bis ${fullDate(exam.applyBy)}`,
    ...latest,
    tone: over ? "warn" : "muted",
  };
}

const nameOf = (catalog: ProgrammeCatalog, exam: StateExamStatus) => moduleShortName(catalog, exam.module);
