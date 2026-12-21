/** The rules of the areas block (EcoBA: Schwerpunktbereiche) as lines with a state, for `AreasCard`. */
import type { AreaCheck, Pool } from "@studium-autopilot/core";
import { plural } from "../../ui/text";

/** The tags of area rules ("two VWL areas") in the words students use. */
export const TAG_LABEL: Readonly<Record<string, string>> = { economics: "VWL", business: "BWL" };

export const span = (range: { min: number; max: number }) =>
  range.min === range.max ? `${range.min}` : `${range.min}–${range.max}`;

export type RuleState = "met" | "open" | "over";

/**
 * The rules of the areas block as lines with a state, every number from the catalog: met, not met yet, or past a limit (an area
 * too many, more ECTS than an area or the block takes), which planning more can't fix.
 */
export function ruleLines(
  check: AreaCheck,
  pool: Extract<Pool, { kind: "areas" }>,
  names: (id: string) => string,
): { state: RuleState; text: string }[] {
  const { count, perArea, ranges, required: requiredAreas } = pool;
  const own = Object.entries(ranges ?? {})
    .map(([id, range]) => `, ${names(id)} ${span(range)}`)
    .join("");
  const tags = Object.keys(check.byTag).map((tag) => TAG_LABEL[tag] ?? tag);
  const state = (ok: boolean, over: boolean): RuleState => (ok ? "met" : over ? "over" : "open");
  const lines = [
    {
      state: state(check.checks.areaCount, check.used.length > count.max),
      text: `${count.min === count.max ? "genau " : ""}${span(count)} ${plural(count.max, "Bereich", "Bereiche")} (jetzt ${check.used.length})`,
    },
    {
      state: state(
        check.checks.range,
        check.used.some((tally) => tally.ects > tally.range.max),
      ),
      text: `${span(perArea)} ECTS je Bereich${own}`,
    },
    {
      state: state(check.checks.total, check.totalEcts > check.required.max),
      text:
        check.required.min === check.required.max
          ? `${check.totalEcts} / ${check.required.max} ECTS gesamt`
          : `${check.totalEcts} ECTS gesamt, ${span(check.required)} nötig`,
    },
  ];
  if (tags.length)
    lines.push({ state: state(check.checks.tags, false), text: `${tags.join("- und ")}-Bereiche wie vorgeschrieben` });
  if (requiredAreas?.length)
    lines.push({
      state: state(check.checks.requiredAreas, false),
      text: `${requiredAreas.map(names).join(" und ")} belegt`,
    });
  return lines;
}

export const RULE_WORD: Readonly<Record<RuleState, string>> = { met: "erfüllt", open: "offen", over: "überschritten" };
