import { describe, expect, it } from "vitest";
import { phaseName, phaseNames } from "./monthPhases";

describe("phaseName", () => {
  it("tells an estimated phase from a published one", () => {
    const exams = { kind: "examPeriod", label: "Haupttermin WS 2026/27", estimated: false } as const;
    expect(phaseName(exams)).toBe("Prüfungsphase");
    expect(phaseName({ ...exams, estimated: true })).toBe("Prüfungsphase (geschätzt)");
    expect(phaseName({ kind: "lectureFree", label: "Weihnachtspause", estimated: false })).toBe("Weihnachtspause");
  });

  it("shares a narrow month's two first cells, and never drops the estimate", () => {
    const exams = { kind: "examPeriod", label: "Haupttermin WS 2026/27", estimated: true } as const;
    const holds = (letters: number) => (text: string) => text.length <= letters;
    expect(phaseNames(exams, holds(30))).toEqual(["Prüfungsphase (geschätzt)", ""]);
    expect(phaseNames(exams, holds(11))).toEqual(["Prüfungen", "(geschätzt)"]);
    expect(phaseNames({ ...exams, estimated: false }, holds(11))).toEqual(["Prüfungen", ""]);
  });
});
