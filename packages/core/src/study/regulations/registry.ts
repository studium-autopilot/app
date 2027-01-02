/**
 * The rules per programme next to its catalog (same id), and the general part each one's exams follow. A programme without
 * an entry has no rules shown, never another programme's. A degree made of parts has the rules its parts and frame make
 * (`compose.ts`), under its composed catalog's id.
 */
import { composedRules } from "./compose";
import { GENERAL_PARTS } from "./generalParts";
import { PROGRAMME_RULES } from "./programmes/index";
import type { ExamProcedure, StudyRules } from "./types";

const own = (catalogId: string): StudyRules | null =>
  PROGRAMME_RULES.find((rules) => rules.catalogId === catalogId) ?? null;

const composed = new Map<string, StudyRules | null>();

export function studyRulesOf(catalogId: string): StudyRules | null {
  if (!catalogId.includes(":")) return own(catalogId);
  if (!composed.has(catalogId)) composed.set(catalogId, composedRules(catalogId, own));
  return composed.get(catalogId) ?? null;
}

export function generalPart(id: string | undefined): ExamProcedure | null {
  return GENERAL_PARTS.find((part) => part.id === id) ?? null;
}

/** The exam rules of the programme's general part (BRPO 2021 for the Bachelor programmes). */
export function examProcedureOf(catalogId: string): ExamProcedure | null {
  return generalPart(studyRulesOf(catalogId)?.procedure);
}
