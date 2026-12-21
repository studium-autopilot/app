/**
 * B.A. Kunstgeschichte as Hauptfach and Nebenfach (BT 2020 under the Fachbereich Altertums- und Kunstwissenschaften's AT 2012),
 * with invented students: a complete plan passes, a typical mistake fails, the Fachnoten are worked out by hand from BT § 10, and
 * there is no Orientierungsprüfung. Composed with the Nebenfach BWL, the degree weighs the Fachnoten five to three (AT § 29 Abs. 2).
 */
import { describe, expect, it } from "vitest";
import hfJson from "../../../data/catalogs/hf-kunstgeschichte-po2020.json";
import nfJson from "../../../data/catalogs/nf-kunstgeschichte-po2020.json";
import { AKU_2012 } from "../catalog/frames/aku2012";
import { catalogOf, partOptions } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { catalogIssues } from "./check";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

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
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const codes = (...numbers: string[]) => numbers.map((n) => `KUG-BA-${n}`);
const keySkills: OwnCourse[] = [{ id: "bq", title: "Praktikum im Museum", ects: 21, passed: true, block: "keySkills" }];

/** An invented Hauptfach student with every module graded. */
const hfTranscript = [
  passed("KUG-BA-01", 2.0),
  passed("KUG-BA-02", 1.7),
  passed("KUG-BA-03", 2.3),
  passed("KUG-BA-04", 1.3),
  passed("KUG-BA-05", 2.7),
  passed("KUG-BA-06", 1.0),
  passed("KUG-BA-07", 2.0),
  passed("KUG-BA-08", 1.7),
  passed("KUG-BA-09", 1.3),
];

describe("B.A. Kunstgeschichte Hauptfach, PO 2020", () => {
  it("passes a complete plan: KUG-BA-01 to 09 and the 21 CP of überfachliche Kompetenzen", () => {
    const check = planCheck(
      hf,
      codes("01", "02", "03", "04", "05", "06", "07", "08", "09").map(planned),
      keySkills,
      "standard",
    );
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("fails a plan without the courses of überfachliche Kompetenzen, or with the excursion module as a Zusatzleistung", () => {
    const plan = codes("01", "02", "03", "04", "05", "06", "07", "08", "09").map(planned);
    expect(failing(planCheck(hf, plan, [], "standard"))).toEqual([["keySkills", "under"]]);
    expect(failing(planCheck(hf, asAdditional(plan, "KUG-BA-08"), keySkills, "standard"))).toEqual([
      ["vertiefung", "under"],
    ]);
  });

  it("weights the Prüfungsmodul 35 % and the other graded modules 65 % by CP (BT § 10 Abs. 1)", () => {
    // 12 · 2,0 + 9 · 1,7 + 9 · 2,3 + 15 · 1,3 + 9 · 2,7 + 9 · 1,0 + 15 · 2,0 + 9 · 1,7 = 158,1; 158,1 / 87 = 1,8172…
    // 0,65 · 1,8172… + 0,35 · 1,3 = 1,1812… + 0,455 = 1,6362…, cut to 1,63.
    expect(overallGrade(hf, hfTranscript, "standard").grade).toBe(1.63);
  });

  it("has no Orientierungsprüfung and follows the AT 2012's exam rules", () => {
    expect(hf.rules.standard?.orientation).toBeUndefined();
    expect(
      ectsSummary(
        { catalog: hf, calendar, profile: profile({ track: "standard" }), modules: [], courses: [] },
        "2027-03-01",
      ).orientation,
    ).toBeNull();
    expect(examProcedureOf("hf-kunstgeschichte-po2020")).toMatchObject({
      id: "aku-ba2012",
      withdrawal: { writtenWorkingDays: 1, oralWorkingDays: 3 },
    });
    expect(studyRulesOf("nf-kunstgeschichte-po2020")?.po).toMatchObject({ from: "WS 2020/21", until: null });
  });
});

describe("Nebenfach Kunstgeschichte, PO 2020", () => {
  it("passes the five compulsory modules and fails a plan that takes KUG-BA-11 as a Zusatzleistung", () => {
    const plan = codes("01", "02", "03", "10", "11").map(planned);
    expect(planCheck(nf, plan, [], "standard").ok).toBe(true);
    expect(failing(planCheck(nf, asAdditional(plan, "KUG-BA-11"), [], "standard"))).toEqual([["pflicht", "under"]]);
  });

  it("takes the CP-weighted mean of the graded exams (BT § 10 Abs. 2) and shares KUG-BA-01 to 03 with the Hauptfach", () => {
    const transcript = [
      passed("KUG-BA-01", 2.3),
      passed("KUG-BA-02", 1.7),
      passed("KUG-BA-03", 2.0),
      passed("KUG-BA-10", 1.3),
      passed("KUG-BA-11", 2.7),
    ];
    // 12 · 2,3 + 9 · 1,7 + 9 · 2,0 + 15 · 1,3 + 15 · 2,7 = 120,9; 120,9 / 60 = 2,015, cut to 2,01.
    expect(overallGrade(nf, transcript, "standard").grade).toBe(2.01);
    const shared = nf.modules.filter((m) => hf.modules.some((h) => h.code === m.code)).map((m) => m.code);
    expect(shared).toEqual(codes("01", "02", "03"));
  });
});

describe("Degrees with Hauptfach Kunstgeschichte", () => {
  it("offers any other Nebenfach, never its own (AT § 3 Abs. 1)", () => {
    const minor = AKU_2012.slots.roles.find((slot) => slot.role === "minor");
    if (!minor) throw new Error("aku2012 has a minor slot");
    const offered = partOptions(AKU_2012, minor, ["hf-kunstgeschichte-po2020"]).map((p) => p.id);
    expect(offered).toEqual(expect.arrayContaining(["nf-bwl-po2023", "nf-vwl-po2023"]));
    expect(offered).not.toContain("nf-kunstgeschichte-po2020");
  });

  it("weighs the Fachnoten five to three with the Nebenfach BWL and cuts to two decimals (AT § 29 Abs. 2, § 22 Abs. 3)", () => {
    const degree = catalogOf({
      programme: "hf-kunstgeschichte-po2020",
      parts: ["hf-kunstgeschichte-po2020", "nf-bwl-po2023"],
    });
    expect(degree.id).toBe("aku2012:hf-kunstgeschichte-po2020+nf-bwl-po2023");
    expect(catalogIssues(degree)).toEqual([]);
    // An invented Nebenfach BWL: (6 · 2,0 + 6 · 1,3) / 12 = 1,65. (5 · 1,63 + 3 · 1,65) / 8 = 13,1 / 8 = 1,6375, cut to 1,63.
    const grade = overallGrade(degree, [...hfTranscript, passed("B110", 2.0), passed("S100", 1.3)], "standard");
    expect(grade.parts?.map((p) => p.mean)).toEqual([1.63, 1.65]);
    expect(grade.grade).toBe(1.63);
  });
});
