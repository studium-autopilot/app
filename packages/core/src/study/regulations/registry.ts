/**
 * The rules per programme next to its catalog (same id), and the general part each one's exams follow. A programme without
 * an entry has no rules shown, never another programme's.
 */
import { GENERAL_PARTS } from "./generalParts";
import { PROGRAMME_RULES } from "./programmes/index";
import type { ExamProcedure, StudyRules } from "./types";

export function studyRulesOf(catalogId: string): StudyRules | null {
  return PROGRAMME_RULES.find((rules) => rules.catalogId === catalogId) ?? null;
}

/** The exam rules of the programme's general part (BRPO 2021 for the Bachelor programmes). */
export function examProcedureOf(catalogId: string): ExamProcedure | null {
  const procedure = studyRulesOf(catalogId)?.procedure;
  return GENERAL_PARTS.find((part) => part.id === procedure) ?? null;
}
