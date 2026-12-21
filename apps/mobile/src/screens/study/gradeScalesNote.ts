/**
 * Why a degree with a Fachnote in Punkten has no Gesamtnote (`OverallGrade.mixedScales`, docs/study-model.md › Grade scales), and
 * where that stands: the frame's grade rule, and what each points part's own ordinance says of the degree
 * (`StudyRules.grade.inDegree`). Pure.
 */
import { frameOf, studyRulesOf, type ProgrammeCatalog, type Sourced } from "@studium-autopilot/core";
import { mainSource, mergedRules, sourceName } from "../model/rules";

export const NO_GESAMTNOTE =
  "Keine Gesamtnote: Wie eine Fachnote in Punkten in sie eingeht, legt keine Ordnung fest. Das entscheidet das Prüfungsamt.";

/** The rules the sentence rests on: the frame's grade rule (KRPO § 35 (2)) and each points part's `inDegree`. */
export function noGesamtnoteRule(catalog: ProgrammeCatalog): Sourced {
  const own = (catalog.composition?.parts ?? [])
    .filter((part) => part.scale)
    .map((part) => studyRulesOf(part.id)?.grade.inDegree);
  const frame = catalog.composition ? frameOf(catalog.composition.frame)?.grade : undefined;
  const main = frame && mainSource(frame);
  return mergedRules(main ? { sources: [main] } : null, ...own);
}

/** "laut § 35 Abs. 2 S. 1 und 2 KRPO 2021, § 23 Abs. 1 S. 2 AT …", every source once; null where none is known. */
export function noGesamtnoteBasis(catalog: ProgrammeCatalog): string | null {
  const names = [...new Set(noGesamtnoteRule(catalog).sources.map((source) => sourceName(source)))];
  return names.length > 0 ? `laut ${names.join(", ")}` : null;
}
