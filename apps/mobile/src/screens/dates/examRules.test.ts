import { examProcedureOf } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examRuleGroups } from "./examRules";

// Rule lines keep "2. Semester" together with a no-break space (`ruleLine`); the tests read them with plain spaces.
const retakeTexts = (catalogId: string) => {
  const procedure = examProcedureOf(catalogId);
  if (!procedure) throw new Error(`no procedure for ${catalogId}`);
  return examRuleGroups(procedure).find((group) => group.title === "Wiederholen")?.lines.map((line) => line.text.replace(/\xa0/g, " ")) ?? [];
};

describe("retake lines", () => {
  it("count each retake from the attempt before it where the general part says so (AT Physik B.Sc. 2013 § 27 Abs. 2)", () => {
    expect(retakeTexts("bsc-physik-po2013")).toContain("Jede Wiederholung spätestens im 2. Semester nach dem vorangegangenen Fehlversuch, sonst 5,0");
  });

  it("give M.Sc. Physik's own deadlines and both cases in words (BT 2025 § 8)", () => {
    const texts = retakeTexts("msc-physik-po2025");
    expect(texts.some((text) => text.startsWith("1. Wiederholung spätestens im folgenden Semester, die 2. innerhalb von 6 Monaten"))).toBe(true);
    expect(texts.some((text) => text.includes("sonst 5,0"))).toBe(false);
  });

  it("count from the attempt before it for Chemie (AT 2014 § 24 Abs. 2), from the first failure for Biochemie (AT 2014 § 24 Abs. 2)", () => {
    expect(retakeTexts("bsc-chemie-po2014")).toContain("Jede Wiederholung spätestens im 2. Semester nach dem vorangegangenen Fehlversuch, sonst 5,0");
    expect(retakeTexts("bsc-biochemie-po2014").some((text) => text.includes("vorangegangenen"))).toBe(false);
  });

  it("give M.Sc. Advanced Biochemistry its own deadlines, each in the semester after the attempt before (BT 2026 § 9)", () => {
    const texts = retakeTexts("msc-advanced-biochemistry-po2026");
    expect(texts).toContain("Jede Wiederholung spätestens im Semester nach dem vorangegangenen Fehlversuch, sonst 5,0");
    expect(texts.some((text) => text.includes("2. Semester") || text.includes("die 2. im 4."))).toBe(false);
  });

  it("speak of the one retake in the singular where the general part allows one (AT Biochemistry M.Sc. 2012)", () => {
    const texts = retakeTexts("msc-biochemistry-po2012");
    expect(texts).toContain("Höchstens 2 Versuche; bestandene Prüfungen können nicht wiederholt werden");
    expect(texts).toContain("Die Wiederholung spätestens im 2. Semester nach der Prüfung, sonst 5,0");
    expect(texts.some((text) => text.includes("Wiederholungen"))).toBe(false);
  });

  it("keep counting from the exam for the Rahmenordnungen", () => {
    expect(retakeTexts("bsc-physik-po2022").some((text) => text.includes("vorangegangenen"))).toBe(false);
  });
});
