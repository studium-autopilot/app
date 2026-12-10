import type { AreaCheck, Pool } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { ruleLines } from "./areaRules";

const POOL: Extract<Pool, { kind: "areas" }> = { kind: "areas", count: { min: 3, max: 3 }, perArea: { min: 15, max: 30 }, minByTag: { economics: 2 } };
const tally = (ects: number) => ({ ects, range: { min: 15, max: 30 } });

/** Only what the rule lines read of a check. */
function check(ects: readonly number[], checks: Partial<AreaCheck["checks"]> = {}): AreaCheck {
  const total = ects.reduce((sum, e) => sum + e, 0);
  return {
    used: ects.map(tally),
    totalEcts: total,
    required: { min: 75, max: 75 },
    byTag: { economics: { used: 1, min: 2 } },
    checks: { areaCount: ects.length === 3, range: ects.every((e) => e >= 15 && e <= 30), total: total === 75, tags: false, requiredAreas: true, ...checks },
  } as unknown as AreaCheck;
}

describe("the areas block's rules", () => {
  it("says which rules are met and which are not yet, never as a control", () => {
    expect(ruleLines(check([6]), POOL, (id) => id).map((line) => `${line.state} ${line.text}`)).toEqual([
      "open genau 3 Bereiche (jetzt 1)",
      "open 15–30 ECTS je Bereich",
      "open 6 / 75 ECTS gesamt",
      "open VWL-Bereiche wie vorgeschrieben",
    ]);
    expect(ruleLines(check([30, 24, 21], { tags: true }), POOL, (id) => id).map((line) => line.state)).toEqual(["met", "met", "met", "met"]);
  });

  it("tells a limit passed apart from a rule not met yet: an area too many, an area or the block over its ECTS", () => {
    const over = ruleLines(check([30, 18, 18, 15]), POOL, (id) => id);
    expect(over[0]).toEqual({ state: "over", text: "genau 3 Bereiche (jetzt 4)" });
    expect(over[2]?.state).toBe("over");
    expect(ruleLines(check([36, 18]), POOL, (id) => id)[1]?.state).toBe("over");
  });
});
