import {
  assignment,
  countsInChoice,
  orientationKind,
  orientationRuleOf,
  trackRules,
  type ModuleFacts,
  type ModuleState,
  type ProgrammeCatalog,
  type TrackChoice,
} from "@studium-autopilot/core";
import { decimal, joinParts, ORIENTATION_LABEL, percent } from "../../ui/text";

/** Factors the regulations put in words ("zählt doppelt", "mit dem halben Gewicht"); any other reads "1,5-fach". */
const FACTOR_WORDS: ReadonlyMap<number, string> = new Map([
  [0.5, "halb"],
  [2, "doppelt"],
  [3, "dreifach"],
]);

/**
 * What a group's weight does to the Gesamtnote: with `share` weighting its share ("66 % der Gesamtnote"); with `factor`
 * weighting how much its ECTS count ("zählt doppelt in der Gesamtnote"), and nothing at factor 1, where a module counts as
 * every module does.
 */
export function gradeWeightPart(weight: number, weighting: "share" | "factor" | undefined): string | null {
  if (weighting !== "factor") return `${percent(weight)} der Gesamtnote`;
  if (weight === 1) return null;
  return `zählt ${FACTOR_WORDS.get(weight) ?? `${decimal(weight, 2)}-fach`} in der Gesamtnote`;
}

/**
 * Where the module stands in the regulations: "Orientierungsprüfung" (or "Fristmodule", `ORIENTATION_LABEL`), the block it counts in (as if planned; left to the
 * "Zählt in" row where the student chooses) and, with more than one weighted group, what that group's weight does to the
 * Gesamtnote. Not in a degree made of parts: a group's weight there is its share of one part's Fachnote, and the parts' shares
 * of the Gesamtnote stand in the grade card.
 */
export function regulationLine(
  catalog: ProgrammeCatalog,
  module: ModuleFacts,
  state: ModuleState | undefined,
  track: TrackChoice,
): string | null {
  const rules = trackRules(catalog, track);
  const parts: (string | null)[] = [];
  const orientation = orientationRuleOf(rules, module.code);
  if (orientation) parts.push(ORIENTATION_LABEL[orientationKind(orientation)].name);
  if (!state?.additional) {
    const current: ModuleState = state ?? { code: module.code, status: "open" };
    const block = assignment(
      catalog,
      module,
      { ...current, status: current.status === "open" ? "planned" : current.status },
      track,
    )?.block;
    if (block && !countsInChoice(catalog, module, track)) parts.push(block.name);
    const group =
      block && module.graded && !rules.grade.parts && rules.grade.groups.length > 1
        ? rules.grade.groups.find((g) => g.blocks.includes(block.id))
        : undefined;
    if (group) parts.push(gradeWeightPart(group.weight, rules.grade.weighting));
  }
  return joinParts(...parts) || null;
}
