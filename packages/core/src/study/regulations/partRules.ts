/**
 * The rules one module or the thesis follows in a degree made of parts: its own part's. Each part is studied under its own general
 * part (a KRPO 2021 Nebenfach beside a Hauptfach under an older Fachbereich's AT, a Lehramt subject's BT on its thesis), so a
 * module's withdrawal and retake rules and the thesis's admission are its part's, never the first part's for all.
 */
import type { ModuleCode } from "../../moduleCode";
import { bundledCatalog } from "../catalog/registry";
import { trackRules } from "../rules/track";
import type { ProgrammeCatalog, TrackChoice } from "../rules/types";
import { examProcedureOf, studyRulesOf } from "./registry";
import type { ExamProcedure, StudyRules } from "./types";

/** The part whose catalog lists the module first, where it counts (AT B.Ed./M.Ed. § 3 (3)); null outside a degree made of parts. */
function partOf(catalog: Pick<ProgrammeCatalog, "composition">, code: ModuleCode): string | null {
  return catalog.composition?.parts.find((part) => bundledCatalog(part.id).modules.some((module) => module.code === code))?.id ?? null;
}

/** The exam rules a module's exams follow: its part's general part in a degree made of parts, else the programme's. */
export function moduleProcedureOf(catalog: Pick<ProgrammeCatalog, "id" | "composition">, code: ModuleCode | null | undefined): ExamProcedure | null {
  const part = code ? partOf(catalog, code) : null;
  return (part === null ? null : examProcedureOf(part)) ?? examProcedureOf(catalog.id);
}

/** The thesis rules of the track: in a degree made of parts those of the part that holds its thesis, else the programme's. */
export function thesisRulesOf(catalog: ProgrammeCatalog, track: TrackChoice): StudyRules["thesis"] {
  const thesis = trackRules(catalog, track).thesis;
  const part = thesis === undefined ? null : partOf(catalog, thesis);
  // A part without thesis rules has none shown, never another part's.
  return part === null ? (studyRulesOf(catalog.id)?.thesis ?? null) : (studyRulesOf(part)?.thesis ?? null);
}
