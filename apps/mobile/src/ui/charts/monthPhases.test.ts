import { describe, expect, it } from "vitest";
import { phaseName, phaseNameDays, phaseNames, type DayPhase } from "./monthPhases";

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

  it("a phase of one day says the estimate before its name, which a narrow cell cuts at its end", () => {
    const holiday = { kind: "lectureFree", label: "Tag der Arbeit", estimated: true } as const;
    expect(phaseNames(holiday, () => false, true)).toEqual(["gesch. Tag der Arbeit", ""]);
    expect(phaseNames({ ...holiday, estimated: false }, () => false, true)).toEqual(["Tag der Arbeit", ""]);
  });
});

describe("phaseNameDays", () => {
  const days = ["2027-01-28", "2027-01-29", "2027-01-30", "2027-01-31"];
  const exams: DayPhase = { kind: "examPeriod", label: "Haupttermin", estimated: true };
  const phaseOn = (day: string) => (day >= "2027-01-29" ? exams : null);
  const short = (text: string) => text.length <= 13;

  it("names a phase on its first days, the estimate on the second", () => {
    expect([...phaseNameDays(days, phaseOn, short)]).toEqual([
      ["2027-01-29", "Prüfungsphase"],
      ["2027-01-30", "(geschätzt)"],
    ]);
  });

  it("keeps the estimate of days beside published ones of the same name", () => {
    const partly = (day: string): DayPhase => ({ ...exams, estimated: day === "2027-01-28" });
    expect([...phaseNameDays(days, partly, () => true)]).toEqual([
      ["2027-01-28", "Prüfungsphase (geschätzt)"],
      ["2027-01-29", "Prüfungsphase"],
    ]);
  });

  it("goes on to the next free day where an exam stands on the first", () => {
    const free = (day: string) => day !== "2027-01-29";
    expect([...phaseNameDays(days, phaseOn, short, free)]).toEqual([
      ["2027-01-30", "Prüfungsphase"],
      ["2027-01-31", "(geschätzt)"],
    ]);
    expect([...phaseNameDays(days, phaseOn, short, (day) => day === "2027-01-31")]).toEqual([
      ["2027-01-31", "gesch. Prüfungsphase"],
    ]);
  });
});
