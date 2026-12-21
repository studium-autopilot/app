/**
 * Politikwissenschaft as Lehramt subject in the B.Ed. in the version of 2018 (BT II 20, AmtlBek 9/2018, amended 19/2020), which
 * students who began before WS 2024/25 keep until 30.09.2029, with invented students: a complete plan passes, a typical mistake
 * fails, the Fachnote is worked out by hand from BT § 8. Composed degree: with Wirtschaftswissenschaft (AT B.Ed. 2015, 43 % each
 * and the thesis 5 %); never with the subject's own version of 2024.
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-politikwissenschaft-po2018.json";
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
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

describe("B.Ed. Lehramt Gymnasium, Fach Politikwissenschaft (BT II 20 of 2018)", () => {
  const modules = [
    "APOL-M1",
    "POL-M2",
    "POL-M3",
    "APOL-BED-M4",
    "POL-M7",
    "APOL-M7",
    "APOL-BED-M7",
    "POL-M6",
    "APOL-BED-M9",
  ];

  it("passes a complete plan with and without the Bachelor-Arbeit in Politikwissenschaft", () => {
    expect(planCheck(bed, modules.map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(bed, [...modules, "APOL-BED-M10"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("fails a plan that takes the Fachdidaktik as a Zusatzleistung", () => {
    expect(failing(planCheck(bed, asAdditional(modules.map(planned), "APOL-BED-M9"), [], "withoutThesis"))).toEqual([
      ["fachdidaktik", "under"],
    ]);
  });

  it("forms the Fachnote from M2 to M7 by CP, one decimal cut; M1, M8 Politische Theorie, M9 and the thesis don't count (BT § 8)", () => {
    const transcript = [
      passed("APOL-M1"),
      passed("POL-M2", 2.0),
      passed("POL-M3", 1.7),
      passed("APOL-BED-M4", 2.3),
      passed("POL-M7", 2.7),
      passed("APOL-M7", 1.3),
      passed("APOL-BED-M7", 1.0),
      passed("POL-M6", 1.0),
      passed("APOL-BED-M9"),
      passed("APOL-BED-M10", 1.0),
    ];
    // 9 · (2,0 + 1,7 + 2,3 + 1,3 + 1,0) + 6 · 2,7 = 74,7 + 16,2 = 90,9; 90,9 / 51 = 1,782…, cut to 1,7.
    expect(overallGrade(bed, transcript, "withThesis").grade).toBe(1.7);
  });

  it("allows 36 CP of M.Ed. modules in advance, follows the AT B.Ed. and runs until 30.09.2029", () => {
    const summary = ectsSummary(
      { catalog: bed, calendar, profile: profile({ track: "withoutThesis" }), modules: [], courses: [] },
      "2027-03-01",
    );
    expect(summary).toMatchObject({ additionalMax: 36, orientation: null });
    expect(examProcedureOf("bed-politikwissenschaft-po2018")?.id).toBe("bed2015");
    expect(studyRulesOf("bed-politikwissenschaft-po2018")?.po).toMatchObject({
      from: "WS 2018/19",
      until: "2029-09-30",
    });
  });
});

describe("composed B.Ed. with Politikwissenschaft (2018)", () => {
  it("with Wirtschaftswissenschaft, the thesis in Politik: weights scaled while the Bildungswissenschaften are missing or have no grade", () => {
    const degree = catalogOf({
      programme: "bed-politikwissenschaft-po2018",
      parts: ["bed-politikwissenschaft-po2018", "bed-wiwi-po2015"],
    });
    expect(degree.id.startsWith("bed2015:bed-politikwissenschaft-po2018+bed-wiwi-po2015")).toBe(true);
    expect(degree.tracks.map((t) => t.name)).toEqual([
      "Bachelorarbeit in Politikwissenschaft",
      "Bachelorarbeit in Wirtschaftswissenschaft",
    ]);
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [
      passed("POL-M2", 2.0),
      passed("POL-M3", 1.7),
      passed("POL-M6", 1.0),
      passed("APOL-BED-M10", 1.3),
      passed("L100", 2.3),
      passed("L101", 2.7),
    ];
    const grade = overallGrade(degree, transcript, "withThesis+withoutThesis");
    // Politik (9 · 2,0 + 9 · 1,7) / 18 = 1,85 → 1,8 (M8 Politische Theorie doesn't count); WiWi (9 · 2,3 + 9 · 2,7) / 18 = 2,5.
    // (0,43 · 1,8 + 0,43 · 2,5 + 0,05 · 1,3) / 0,91 = 1,914 / 0,91 = 2,103… → 2,1.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 2.5],
      ["thesis", 1.3],
    ]);
    expect(grade.grade).toBe(2.1);
  });

  it("never pairs the 2018 version with the subject's version of 2024", () => {
    const frame = frameOf("bed2015");
    const slot = frame && partSlot(frame);
    if (!frame || !slot) throw new Error("bed2015 has no second subject slot");
    const second = partOptions(frame, slot, ["bed-politikwissenschaft-po2018"]).map((p) => p.id);
    expect(second).toContain("bed-wiwi-po2015");
    expect(second).not.toContain("bed-politikwissenschaft-po2024");
  });
});
