/**
 * The rules one module or the thesis follows in a degree made of parts: its own part's. Each part is studied under its own general
 * part (a KRPO 2021 Nebenfach beside a Hauptfach under an older Fachbereich's AT, a Lehramt subject's BT on its thesis), so a
 * module's withdrawal and retake rules and the thesis's admission are its part's, never the first part's for all.
 */
import type { ModuleCode } from "../../moduleCode";
import type { IsoDate } from "../../time/isoDate";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import { trackRules } from "../rules/track";
import type { ProgrammeCatalog, TrackChoice } from "../rules/types";
import { examProcedureOf, generalPart, studyRulesOf } from "./registry";
import type { ExamProcedure, PoChange, PoValidity, StudyRules } from "./types";

/**
 * The part whose catalog lists the module first, where it counts (AT B.Ed./M.Ed. § 3 (3)); null outside a degree made of parts.
 * Reads `part.modules` recorded during composition first, falling back to bundled catalogs only where absent.
 */
function partOf(catalog: Pick<ProgrammeCatalog, "composition">, code: ModuleCode): string | null {
  const lists = (part: NonNullable<ProgrammeCatalog["composition"]>["parts"][number]) =>
    part.modules
      ? part.modules.includes(code)
      : PROGRAMMES.some((programme) => programme.id === part.id) &&
        bundledCatalog(part.id).modules.some((module) => module.code === code);
  return catalog.composition?.parts.find(lists)?.id ?? null;
}

/** A programme's general part as it holds for one module: with the Orientierungsprüfung's retakes, the home's withdrawal. */
function procedureFor(catalogId: string, code: ModuleCode | null | undefined): ExamProcedure | null {
  const procedure = examProcedureOf(catalogId);
  const rules = studyRulesOf(catalogId);
  if (!procedure || !rules || !code) return procedure;
  const retake = rules.orientationRetake?.modules.includes(code) ? rules.orientationRetake : null;
  const home = rules.importedExams?.modules.includes(code) ? generalPart(rules.importedExams.procedure) : null;
  if (!retake && !home) return procedure;
  return {
    ...procedure,
    ...(retake ? { retake } : {}),
    ...(home ? { withdrawal: home.withdrawal, illness: home.illness, noShow: home.noShow } : {}),
  };
}

/**
 * The exam rules a module's exams follow: its part's general part in a degree made of parts, else the programme's, with what the
 * ordinance sets apart for the module. Every reader of a retake or a withdrawal asks here.
 */
export function moduleProcedureOf(
  catalog: Pick<ProgrammeCatalog, "id" | "composition">,
  code: ModuleCode | null | undefined,
): ExamProcedure | null {
  const part = code ? partOf(catalog, code) : null;
  return (part === null ? null : procedureFor(part, code)) ?? procedureFor(catalog.id, code);
}

/** The programmes of the degree under a general part (its parts, else itself), for what their rules set apart from it. */
export function rulesUnder(
  catalog: Pick<ProgrammeCatalog, "id" | "composition">,
  procedure: ExamProcedure,
): StudyRules[] {
  const ids = catalog.composition?.parts.map((part) => part.id) ?? [catalog.id];
  return ids.flatMap((id) => {
    const rules = studyRulesOf(id);
    return rules?.procedure === procedure.id ? [rules] : [];
  });
}

/** A general part the degree's exams follow and the names of the parts studied under it; none named where there is only one. */
export interface PartProcedure {
  procedure: ExamProcedure;
  parts: readonly string[];
}

/**
 * Each distinct general part the degree's exams follow, in its parts' order, with the parts under it: a KRPO Hauptfach and a
 * Nebenfach under an older Fachbereich's AT give two. Where every part shares one, or outside a degree made of parts, the one.
 */
export function partProcedures(catalog: Pick<ProgrammeCatalog, "id" | "composition">): PartProcedure[] {
  const own = examProcedureOf(catalog.id);
  const out: { procedure: ExamProcedure; parts: string[] }[] = [];
  for (const part of catalog.composition?.parts ?? []) {
    // As `moduleProcedureOf`: a part without its own general part follows the degree's.
    const procedure = examProcedureOf(part.id) ?? own;
    if (!procedure) continue;
    const entry = out.find((e) => e.procedure.id === procedure.id);
    if (entry) entry.parts.push(part.name);
    else out.push({ procedure, parts: [part.name] });
  }
  if (out.length > 1) return out;
  const one = out[0]?.procedure ?? own;
  return one ? [{ procedure: one, parts: [] }] : [];
}

/**
 * The changes to a next PO the student may still ask for on that day: each part's own in a degree made of parts, with its index, as
 * its own Besonderer Teil sets it; else the programme's.
 */
export function openPoChanges(
  catalog: Pick<ProgrammeCatalog, "id" | "composition">,
  today: IsoDate,
): { po: PoValidity; change: PoChange; part?: number }[] {
  const parts = catalog.composition?.parts;
  return (parts?.map((part) => part.id) ?? [catalog.id]).flatMap((id, index) => {
    const po = studyRulesOf(id)?.po;
    return po?.changeBy && today <= po.changeBy.date
      ? [{ po, change: po.changeBy, ...(parts ? { part: index } : {}) }]
      : [];
  });
}

/** The thesis rules of the track: in a degree made of parts those of the part that holds its thesis, else the programme's. */
export function thesisRulesOf(catalog: ProgrammeCatalog, track: TrackChoice): StudyRules["thesis"] {
  const thesis = trackRules(catalog, track).thesis;
  // A degree whose thesis no part the app has holds (a Lehramt thesis in the subject still missing) shows none, never a part's.
  if (catalog.composition && thesis === undefined) return null;
  const part = thesis === undefined ? null : partOf(catalog, thesis);
  // A part without thesis rules has none shown, never another part's.
  return part === null ? (studyRulesOf(catalog.id)?.thesis ?? null) : (studyRulesOf(part)?.thesis ?? null);
}
