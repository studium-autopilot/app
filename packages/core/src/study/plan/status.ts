/**
 * Module status as one enum. The plugin had two flags (gewählt, semester_geplant) next to the status; here choosing or
 * scheduling a module is the status `planned`, and every view asks the study rules' `inPlan`.
 */
import type { ModuleCode } from "../../moduleCode";
import type { ExamSitting } from "../semester/calendar";
import type { SemesterName } from "../semester/semesterName";

export type ModuleStatus = "open" | "planned" | "registered" | "running" | "passed" | "failed" | "recognised";

/** In the order of a module's life, for pickers. */
export const MODULE_STATUSES: readonly ModuleStatus[] = [
  "open",
  "planned",
  "registered",
  "running",
  "passed",
  "failed",
  "recognised",
];

/** The student's state of one module. Absent rows mean `open` with defaults. */
export interface ModuleState {
  code: ModuleCode;
  status: ModuleStatus;
  /** On the scale of the catalog's `grades` (1.0–5.0). Absent for ungraded modules and for a pass without grade (recognised as "bestanden"). */
  grade?: number;
  attempt?: number;
  /** Where the student schedules it; otherwise the model plan of the track decides. */
  plannedSemester?: SemesterName;
  /** Haupttermin or Nachholtermin, the student's choice; default `main`. */
  examSitting?: ExamSitting;
  /** "Zählt in": the block or area the student put it in; absent, the first place that takes it. */
  countsIn?: string;
  /** Zusatzleistung: in the transcript only; no ECTS towards the total and no grade. */
  additional?: boolean;
}

export function isDone(status: ModuleStatus): boolean {
  return status === "passed" || status === "recognised";
}

export function stateOf(states: readonly ModuleState[], code: ModuleCode): ModuleState | undefined {
  return states.find((state) => state.code === code);
}
