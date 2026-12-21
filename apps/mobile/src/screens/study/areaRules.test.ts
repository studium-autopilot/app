import type { AreaCheck, Pool } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { ruleLines } from "./areaRules";

const pool = (min: number, max: number) =>
  ({ kind: "areas", count: { min, max }, perArea: { min: 12, max: 30 } }) as unknown as Extract<
    Pool,
    { kind: "areas" }
  >;
const check = (used: number) =>
  ({
    areas: [],
    used: Array.from({ length: used }, () => ({ ects: 12, range: { min: 12, max: 30 } })),
    unassigned: [],
    totalEcts: 12 * used,
    required: { min: 60, max: 60 },
    byTag: {},
    checks: { areaCount: true, range: true, total: false, tags: true, requiredAreas: true },
    ok: false,
  }) as unknown as AreaCheck;

describe("ruleLines", () => {
  it("counts one area in the singular", () => {
    expect(ruleLines(check(1), pool(1, 1), (id) => id)[0]?.text).toBe("genau 1 Bereich (jetzt 1)");
  });

  it("counts a range and several areas in the plural", () => {
    expect(ruleLines(check(1), pool(1, 2), (id) => id)[0]?.text).toBe("1–2 Bereiche (jetzt 1)");
    expect(ruleLines(check(2), pool(2, 2), (id) => id)[0]?.text).toBe("genau 2 Bereiche (jetzt 2)");
  });
});
