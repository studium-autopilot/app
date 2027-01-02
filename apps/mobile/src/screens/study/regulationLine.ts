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

/** Clean quarter/half/integer factors that ordinances actually state as weights; non-quarter ones encode percentage shares. */
const isCleanFactor = (weight: number) => Math.abs(weight * 4 - Math.round(weight * 4)) < 1e-6;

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
 * Gesamtnote (or Fachnote, for catalogs whose synthetic factors encode percentage shares such as Nebenfach Rechtswissenschaft).
 * Not in a degree made of parts: a group's weight there is its share of one part's Fachnote, and the parts' shares of the
 * Gesamtnote stand in the grade card.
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
    if (group) {
      if (rules.grade.weighting === "factor" && !rules.grade.groups.every((g) => isCleanFactor(g.weight))) {
        const share = (module.ects * group.weight) / 100;
        if (share > 0 && share <= 1) parts.push(`${percent(share)} der ${catalog.part ? "Fachnote" : "Gesamtnote"}`);
      } else if (group.exams !== undefined) {
        // Every exam counts the same: the module's own share, since the group's would read as the module's or its block's.
        parts.push(gradeWeightPart(group.weight / group.exams, undefined));
      } else {
        parts.push(gradeWeightPart(group.weight, rules.grade.weighting));
      }
    }
  }
  return joinParts(...parts) || null;
}
