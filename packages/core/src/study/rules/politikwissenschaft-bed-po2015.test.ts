/**
 * Politikwissenschaft as Lehramt subject in the B.Ed. in the version of 2015 (BT II 20, AmtlBek 15/2015), which students who began
 * before WS 2018/19 and didn't switch keep until 30.09.2029, with invented students: a complete plan passes, a typical mistake
 * fails, the Fachnote is worked out by hand from BT § 8. Composed degree: with Wirtschaftswissenschaft (AT B.Ed. 2015, 43 % each and
 * the thesis 5 %); never with the subject's versions of 2018 or 2024.
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-politikwissenschaft-po2015.json";
import { catalogOf, partOptions, partSlot } from "../catalog/degree";
import { frameOf } from "../catalog/frames";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const bed = bedJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({ code, status: "passed", ...(grade !== undefined ? { grade } : {}) });
const asAdditional = (states: readonly ModuleState[], code: string) => states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) => check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

describe("B.Ed. Lehramt Gymnasium, Fach Politikwissenschaft (BT II 20 of 2015)", () => {
  const modules = ["POL15-M1", "POL15-M2", "POL15-M3", "APOL-BED-M7", "APOL-M7", "POL-M6", "POL15-M7", "POL15-M8"];

  it("passes a complete plan of 81 CP, and of 87 with the Bachelor-Arbeit in Politikwissenschaft", () => {
    expect(planCheck(bed, modules.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed, [...modules, "APOL-BED-M10"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("fails a plan that takes the Fachdidaktik as a Zusatzleistung", () => {
    expect(failing(planCheck(bed, asAdditional(modules.map(planned), "POL15-M8"), [], "withoutThesis"))).toEqual([["fachdidaktik", "under"]]);
  });

  it("forms the Fachnote from M2 to M7 by CP, one decimal cut; M1, the graded M8 Fachdidaktik and the thesis don't count (BT § 8)", () => {
    const transcript = [
      passed("POL15-M1"), passed("POL15-M2", 2.0), passed("POL15-M3", 1.7), passed("APOL-BED-M7", 2.3), passed("APOL-M7", 1.3), passed("POL-M6", 1.0),
      passed("POL15-M7", 3.0), passed("POL15-M8", 1.0), passed("APOL-BED-M10", 1.0),
    ];
    // 12 · 2,0 + 9 · (1,7 + 2,3 + 1,3 + 1,0 + 3,0) = 24,0 + 83,7 = 107,7; 107,7 / 57 = 1,889…, cut to 1,8.
    expect(overallGrade(bed, transcript, "withThesis").grade).toBe(1.8);
  });

  it("has no Vorleistungen of its own, follows the AT B.Ed. and runs until 30.09.2029", () => {
    const summary = ectsSummary({ catalog: bed, calendar, profile: profile({ track: "withoutThesis" }), modules: [], courses: [] }, "2027-03-01");
    expect(summary).toMatchObject({ additionalMax: null, orientation: null });
    expect(examProcedureOf("bed-politikwissenschaft-po2015")?.id).toBe("bed2015");
    expect(studyRulesOf("bed-politikwissenschaft-po2015")?.po).toMatchObject({ from: "WS 2015/16", until: "2029-09-30" });
    expect(studyRulesOf("bed-politikwissenschaft-po2015")?.grade).toMatchObject({ decimals: 1, cut: true });
  });
});

describe("composed B.Ed. with Politikwissenschaft (2015)", () => {
  it("with Wirtschaftswissenschaft, the thesis in Politik: weights scaled while the Bildungswissenschaften are missing", () => {
    const degree = catalogOf({ programme: "bed-politikwissenschaft-po2015", parts: ["bed-politikwissenschaft-po2015", "bed-wiwi-po2015"] });
    expect(degree.id).toBe("bed2015:bed-politikwissenschaft-po2015+bed-wiwi-po2015");
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [
      passed("POL15-M2", 2.0), passed("POL15-M3", 1.7), passed("POL-M6", 1.0), passed("APOL-BED-M10", 1.3), passed("L100", 2.3), passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, transcript, "withThesis+withoutThesis");
    // Politik (12 · 2,0 + 9 · 1,7 + 9 · 1,0) / 30 = 48,3 / 30 = 1,61 → 1,6; WiWi (9 · 2,3 + 9 · 2,7) / 18 = 2,5.
    // (0,43 · 1,6 + 0,43 · 2,5 + 0,05 · 1,3) / 0,91 = 1,828 / 0,91 = 2,008… → 2,0.
    expect(grade.parts?.map((p) => [p.part, p.mean])).toEqual([
      [0, 1.6],
      [1, 2.5],
      ["thesis", 1.3],
    ]);
    expect(grade.grade).toBe(2);
  });

  it("never pairs the 2015 version with the subject's versions of 2018 or 2024", () => {
    const frame = frameOf("bed2015");
    const slot = frame && partSlot(frame);
    if (!frame || !slot) throw new Error("bed2015 has no second subject slot");
    const second = partOptions(frame, slot, ["bed-politikwissenschaft-po2015"]).map((p) => p.id);
    expect(second).toContain("bed-wiwi-po2015");
    expect(second).not.toContain("bed-politikwissenschaft-po2018");
    expect(second).not.toContain("bed-politikwissenschaft-po2024");
  });
});
