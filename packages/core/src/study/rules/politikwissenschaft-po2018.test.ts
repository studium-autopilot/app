/**
 * Politikwissenschaft as Hauptfach and Nebenfach of the B.A. PO 2018, under the Institut's general part of 2018 (frame `pol2018`),
 * with invented students: a complete plan passes, a typical mistake fails, each part's Fachnote is worked out by hand from BT § 12,
 * and the Orientierungsprüfung (AT § 9, BT § 8) is a real one. Composed degree: the Hauptfach with the Nebenfach BWL, the Fachnoten
 * weighted 5 : 3 and cut to two decimals (AT § 29 Abs. 2); the Nebenfach Politikwissenschaft never joins a Hauptfach
 * Politikwissenschaft of any PO.
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-politikwissenschaft-po2018.json";
import nfJson from "../../../data/catalogs/nf-politikwissenschaft-po2018.json";
import { catalogOf, partOptions, partSlot } from "../catalog/degree";
import { frameOf } from "../catalog/frames";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import type { OwnCourse } from "./ects";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const hf = hfJson as unknown as ProgrammeCatalog;
const nf = nfJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
const asAdditional = (states: readonly ModuleState[], code: string) =>
  states.map((s) => (s.code === code ? { ...s, additional: true } : s));
const course = (id: string, ects: number): OwnCourse => ({
  id,
  title: `Kurs ${id}`,
  ects,
  passed: true,
  block: "keySkills",
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const summary = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01");

describe("B.A. Politikwissenschaft Hauptfach, PO 2018", () => {
  const compulsory = [
    "APOL-M1",
    "POL-M2",
    "POL-M3",
    "APOL-BED-M4",
    "POL-M6",
    "POL-HF-M7",
    "APOL-M7",
    "POL-M9",
    "APOL-M16",
  ];
  const keySkills = [course("praktikum", 9), course("sprache", 6), course("sp", 6)];

  it("passes a complete plan: Pflicht, one Vertiefung, 21 CP Schlüsselqualifikationen and the thesis", () => {
    const check = planCheck(hf, [...compulsory, "POL18-M10"].map(planned), keySkills, "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect((hf.rules.standard as TrackRules).totalEcts).toBe(120);
  });

  it("fails with two Vertiefungen and only 15 CP of Schlüsselqualifikationen", () => {
    const check = planCheck(
      hf,
      [...compulsory, "POL18-M9", "POL18-M13"].map(planned),
      keySkills.slice(0, 2),
      "standard",
    );
    expect(failing(check)).toEqual([
      ["vertiefung", "over"],
      ["keySkills", "under"],
    ]);
  });

  it("weights the thesis 25 % and the other graded modules 75 % by CP, two decimals; module 1 is ungraded (BT § 12 Abs. 1)", () => {
    const grades: [string, number][] = [
      ["POL-M2", 2.0],
      ["POL-M3", 1.7],
      ["APOL-BED-M4", 2.3],
      ["POL-M6", 1.0],
      ["POL-HF-M7", 2.7],
      ["APOL-M7", 1.3],
      ["POL-M9", 2.0],
      ["POL18-M10", 1.7],
    ];
    const transcript = [
      passed("APOL-M1"),
      ...grades.map(([code, grade]) => passed(code, grade)),
      passed("APOL-M16", 2.3),
    ];
    // 9 · (2,0 + 1,7 + 2,3 + 1,0 + 2,7 + 1,3 + 1,7) + 12 · 2,0 = 114,3 + 24,0 = 138,3; 138,3 / 75 = 1,844.
    // 0,75 · 1,844 + 0,25 · 2,3 = 1,383 + 0,575 = 1,958, cut to 1,95.
    expect(overallGrade(hf, transcript, "standard").grade).toBe(1.95);
  });

  it("has an Orientierungsprüfung of modules 1 to 3 by the end of FS 3 and follows the AT 2018 until 30.09.2029", () => {
    expect(summary(hf, [passed("APOL-M1"), passed("POL-M2", 2.0)]).orientation).toMatchObject({
      kind: "orientationExam",
      ects: 21,
      required: 30,
      met: false,
    });
    expect(summary(hf, [passed("APOL-M1"), passed("POL-M2", 2.0), passed("POL-M3", 1.7)]).orientation).toMatchObject({
      ects: 30,
      met: true,
    });
    expect(examProcedureOf("hf-politikwissenschaft-po2018")?.id).toBe("pol-ba2018");
    expect(studyRulesOf("hf-politikwissenschaft-po2018")?.po).toMatchObject({
      from: "WS 2018/19",
      until: "2029-09-30",
    });
  });
});

describe("B.A. Politikwissenschaft Nebenfach, PO 2018", () => {
  const all = ["APOL-NF-M1", "POL-M2", "POL-M3", "POL-M6", "POL-HF-M7", "APOL-BED-M4", "APOL-M7"];

  it("passes a complete plan of its seven compulsory modules", () => {
    expect(planCheck(nf, all.map(planned), [], "standard").ok).toBe(true);
  });

  it("fails a plan that takes module 4 as a Zusatzleistung", () => {
    expect(failing(planCheck(nf, asAdditional(all.map(planned), "APOL-BED-M4"), [], "standard"))).toEqual([
      ["pflicht", "under"],
    ]);
  });

  it("takes the CP-weighted mean of the graded modules, two decimals (BT § 12 Abs. 2)", () => {
    const transcript = [
      passed("APOL-NF-M1", 1.7),
      passed("POL-M2", 2.0),
      passed("POL-M3", 2.3),
      passed("POL-M6", 1.0),
      passed("POL-HF-M7", 2.7),
      passed("APOL-BED-M4", 3.0),
      passed("APOL-M7", 1.3),
    ];
    // 6 · 1,7 + 9 · (2,0 + 2,3 + 1,0 + 2,7 + 3,0 + 1,3) = 10,2 + 110,7 = 120,9; 120,9 / 60 = 2,015, cut to 2,01.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(2.01);
  });

  it("has an Orientierungsprüfung of modules 1 to 3 (24 CP) by the end of FS 3", () => {
    expect(summary(nf, [passed("APOL-NF-M1", 2.0), passed("POL-M2", 2.3)]).orientation).toMatchObject({
      kind: "orientationExam",
      ects: 15,
      required: 24,
      met: false,
    });
    expect(
      summary(nf, [passed("APOL-NF-M1", 2.0), passed("POL-M2", 2.3), passed("POL-M3", 1.7)]).orientation,
    ).toMatchObject({ ects: 24, met: true });
    expect(examProcedureOf("nf-politikwissenschaft-po2018")?.id).toBe("pol-ba2018");
  });
});

describe("composed degrees with Politikwissenschaft PO 2018", () => {
  it("Hauptfach Politikwissenschaft 2018 and Nebenfach BWL: Fachnoten 5 : 3, two decimals cut", () => {
    const degree = catalogOf({
      programme: "hf-politikwissenschaft-po2018",
      parts: ["hf-politikwissenschaft-po2018", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("pol2018:hf-politikwissenschaft-po2018+nf-bwl-po2023");
    expect((degree.rules.standard as TrackRules).totalEcts).toBe(180);
    expect(catalogIssues(degree)).toEqual([]);
    const transcript = [
      passed("POL-M2", 2.0),
      passed("POL-M3", 1.7),
      passed("APOL-M16", 1.3),
      passed("B110", 2.3),
      passed("S100", 1.7),
    ];
    const grade = overallGrade(degree, transcript, "standard");
    // Hauptfach: 0,75 · (9 · 2,0 + 9 · 1,7) / 18 + 0,25 · 1,3 = 1,3875 + 0,325 = 1,7125 → 1,71; Nebenfach BWL (2,3 + 1,7) / 2 = 2,0.
    // (5 · 1,71 + 3 · 2,0) / 8 = 14,55 / 8 = 1,81875 → 1,81.
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.71, 2]);
    expect(grade.grade).toBe(1.81);
  });

  it("never pairs a Politikwissenschaft Hauptfach with a Politikwissenschaft Nebenfach of any PO", () => {
    const minorsOf = (frameId: string, head: string) => {
      const frame = frameOf(frameId);
      const slot = frame && partSlot(frame);
      if (!frame || !slot) throw new Error(`${frameId} has no Nebenfach slot`);
      return partOptions(frame, slot, [head]).map((p) => p.id);
    };
    const for2018 = minorsOf("pol2018", "hf-politikwissenschaft-po2018");
    expect(for2018).toEqual(expect.arrayContaining(["nf-bwl-po2023", "nf-vwl-po2023"]));
    for (const id of [
      "nf-politikwissenschaft-po2018",
      "nf-politikwissenschaft-po2019",
      "nf-politikwissenschaft-po2024",
    ])
      expect(for2018).not.toContain(id);
    expect(minorsOf("krpo2021", "hf-politikwissenschaft-po2024")).not.toContain("nf-politikwissenschaft-po2018");
  });
});

describe("B.A. Politikwissenschaft PO 2018, recommended semesters", () => {
  // A module offered once a year sits in a semester of its term for a winter start, unless the BT's plan itself puts it in the
  // other term; then the catalog keeps the BT's semester and names the conflict in its "terms" gap.
  it("recommends a module offered once a year in a semester of that term, or names the BT's conflict", () => {
    for (const catalog of [hf, nf]) {
      const offTerm = catalog.modules
        .filter(
          (m) => m.offered.length === 1 && (m.recommendedSemester % 2 === 1 ? "winter" : "summer") !== m.offered[0],
        )
        .map((m) => m.code);
      expect(offTerm, catalog.id).toEqual(catalog.gaps.find((g) => g.id === "terms")?.modules ?? []);
    }
  });
});
