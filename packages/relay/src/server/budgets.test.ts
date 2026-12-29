import { describe, expect, it } from "vitest";
import { BUDGETS, brakeStep, NEW_DEVICES_AT, OPEN_SHARE, openShareUsed, type BudgetCounts } from "./budgets";
import { OPEN } from "./limits";

const NONE: BudgetCounts = {
  requests: 0,
  rowsWritten: 0,
  rowsRead: 0,
  classA: 0,
  classB: 0,
  bytes: 0,
  creations: 0,
};

describe("the open spaces' pool", () => {
  it("full and with its share of the day used up, never brakes the attested spaces", () => {
    const worst: BudgetCounts = {
      ...NONE,
      requests: BUDGETS.requests * OPEN_SHARE,
      rowsWritten: BUDGETS.rowsWritten * OPEN_SHARE,
      rowsRead: BUDGETS.rowsRead * OPEN_SHARE,
      classA: BUDGETS.classA * OPEN_SHARE,
      classB: BUDGETS.classB * OPEN_SHARE,
      bytes: OPEN.atOnce * OPEN.spaceBytes,
    };
    expect(brakeStep(worst, worst)).toEqual({ step: 0, reasons: [] });
    expect(worst.bytes).toBeLessThan((BUDGETS.bytes * NEW_DEVICES_AT) / 1.5);
  });

  it("counts for no more than its share, however much a burst used past it", () => {
    for (const name of ["requests", "rowsRead", "rowsWritten", "classA", "classB"] as const) {
      const burst = { ...NONE, [name]: BUDGETS[name] * 3 };
      expect(brakeStep(burst, burst), name).toEqual({ step: 0, reasons: [] });
      // The attested spaces' own use still brakes, beside what the share takes.
      const attested = BUDGETS[name] * (1 - OPEN_SHARE);
      const both = brakeStep({ ...burst, [name]: burst[name] + attested }, burst);
      expect(both.step, name).toBeGreaterThanOrEqual(2);
      expect(both.reasons, name).toEqual([name]);
    }
  });

  it("waits once any one budget's share is used", () => {
    expect(openShareUsed(NONE)).toBe(false);
    for (const name of ["requests", "rowsRead", "rowsWritten", "classA", "classB"] as const) {
      expect(openShareUsed({ ...NONE, [name]: BUDGETS[name] * OPEN_SHARE - 1 }), name).toBe(false);
      expect(openShareUsed({ ...NONE, [name]: BUDGETS[name] * OPEN_SHARE }), name).toBe(true);
    }
  });
});
