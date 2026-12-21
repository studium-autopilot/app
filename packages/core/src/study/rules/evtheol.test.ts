/**
 * Evangelische Theologie as a Lehramt subject (B.Ed. 2015 as amended 2018, M.Ed. 2018), each part on its own with invented
 * students: a complete plan passes, a typical mistake fails, and a small transcript gives the Fachnote worked out by hand; then a
 * B.Ed. degree with a Gesamtnote across its parts.
 */
import { describe, expect, it } from "vitest";
import bedJson from "../../../data/catalogs/bed-evangelische-theologie-po2015.json";
import medJson from "../../../data/catalogs/med-evangelische-theologie-po2018.json";
import { catalogOf } from "../catalog/degree";
import type { ModuleState } from "../plan/status";
import { atMed } from "../regulations/lehramtSources";
import { studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const bed = bedJson as unknown as ProgrammeCatalog;
const med = medJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});

describe("B.Ed. Evangelische Theologie, PO 2015 as amended 2018", () => {
  const rest = ["EVTH-B5", "EVTH-B6d", "EVTH-B7"];

  it("passes three disciplines with the Proseminararbeit and one with the Vorlesungsprüfung, 81 CP", () => {
    const check = planCheck(
      bed,
      ["EVTH-B1a", "EVTH-B2a", "EVTH-B3a", "EVTH-B4b", ...rest].map(planned),
      [],
      "withoutThesis",
    );
    expect(check.ok).toBe(true);
    expect(check.sums[0]).toMatchObject({ ects: 51, ok: true });
    expect(
      planCheck(
        bed,
        ["EVTH-B1a", "EVTH-B2a", "EVTH-B3a", "EVTH-B4b", ...rest, "EVTH-B8"].map(planned),
        [],
        "withThesis",
      ).ok,
    ).toBe(true);
  });

  it("fails with two Vorlesungsprüfungen: the four disciplines make 50 CP, not 51", () => {
    const check = planCheck(
      bed,
      ["EVTH-B1a", "EVTH-B2a", "EVTH-B3b", "EVTH-B4b", ...rest].map(planned),
      [],
      "withoutThesis",
    );
    expect(check.sums[0]).toMatchObject({ ects: 50, ok: false });
    expect(check.ok).toBe(false);
  });

  it("weights all graded modules by their CP, without the thesis, cut to one decimal", () => {
    const transcript = [
      passed("EVTH-B1a", 1.3),
      passed("EVTH-B2a", 2.0),
      passed("EVTH-B3a", 1.7),
      passed("EVTH-B4b", 2.3),
      passed("EVTH-B5", 1.0),
      passed("EVTH-B6d", 2.7),
      passed("EVTH-B7", 1.3),
      passed("EVTH-B8", 1.0),
    ];
    // (13 · (1,3 + 2,0 + 1,7) + 12 · 2,3 + 8 · 1,0 + 13 · 2,7 + 9 · 1,3) / 81 = (65 + 27,6 + 8 + 35,1 + 11,7) / 81 = 147,4 / 81
    // = 1,819…, cut to 1,8. The thesis (6 CP, 1,0) would give 153,4 / 87 = 1,76… → 1,7.
    const grade = overallGrade(bed, transcript, "withThesis");
    expect(grade.missing).toEqual([]);
    expect(grade.grade).toBe(1.8);
  });

  it("names the later deadline for an ancient language the Abitur doesn't show (AT § 1 Abs. 8)", () => {
    for (const id of ["bed-evangelische-theologie-po2015", "med-evangelische-theologie-po2018"]) {
      expect(studyRulesOf(id)?.allExamsBy?.wording).toContain("Latinum oder Graecum");
      expect(studyRulesOf(id)?.allExamsBy?.sources.map((source) => source.ref)).toContain("§ 1 Abs. 8 S. 1, 3 und 4");
    }
  });

  it("allows M1 and M2 of the M.Ed. in advance, 20 CP", () => {
    expect(studyRulesOf("bed-evangelische-theologie-po2015")?.additional?.maxEcts).toBe(20);
  });

  it("records M1 and M2 passed in advance as additional CP, outside the subject's CP and Fachnote (BT § 3 Abs. 3, 2020)", () => {
    const subject = ["EVTH-B1a", "EVTH-B2a", "EVTH-B3a", "EVTH-B4b", ...rest].map((code) => passed(code, 2.0));
    const modules = [...subject, passed("EVTH-M1", 1.0), passed("EVTH-M2", 1.0)];
    const summary = ectsSummary(
      { catalog: bed, calendar, profile: profile({ track: "withoutThesis" }), modules, courses: [] },
      "2027-03-01",
    );
    expect(summary.additional).toBe(20);
    expect(summary.earned).toBe(81);
    expect(overallGrade(bed, modules, "withoutThesis").grade).toBe(2.0);
    expect(planCheck(bed, modules, [], "withoutThesis").ok).toBe(true);
  });
});

describe("M.Ed. Evangelische Theologie, PO 2018", () => {
  it("passes M1 to M3, with the Masterarbeit where it is written here", () => {
    expect(planCheck(med, ["EVTH-M1", "EVTH-M2", "EVTH-M3"].map(planned), [], "withoutThesis").ok).toBe(true);
    expect(planCheck(med, ["EVTH-M1", "EVTH-M2", "EVTH-M3", "EVTH-M4"].map(planned), [], "withThesis").ok).toBe(true);
  });

  it("weights the modules by their CP without the Masterarbeit, cut to one decimal", () => {
    const transcript = [passed("EVTH-M1", 1.0), passed("EVTH-M2", 1.3), passed("EVTH-M3", 4.0), passed("EVTH-M4", 4.0)];
    // (10 · 1,0 + 10 · 1,3 + 8 · 4,0) / 28 = 55 / 28 = 1,964…, cut to 1,9 (rounded 2,0; unweighted 2,1).
    expect(overallGrade(med, transcript, "withThesis").grade).toBe(1.9);
  });
});

describe("the M.Ed. Masterarbeit in Evangelischer Theologie", () => {
  it("asks the Schulpraxissemester passed next to the BT's own condition (AT M.Ed. § 15 S. 1 Nr. 4), as the AT asks of every subject", () => {
    for (const id of ["med-evangelische-theologie-po2018"]) {
      const admission = studyRulesOf(id)?.thesis?.admission;
      expect(admission?.wording).toMatch(/Schulpraxissemester bestanden$/);
      expect(admission?.sources).toEqual(expect.arrayContaining([atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")]));
    }
  });
});

describe("a B.Ed. degree with Evangelische Theologie", () => {
  it("with Wirtschaftswissenschaft, thesis in Evangelische Theologie: 43 : 43 : 5, scaled while a part has no grades", () => {
    const degree = catalogOf({
      programme: "bed-evangelische-theologie-po2015",
      parts: ["bed-evangelische-theologie-po2015", "bed-wiwi-po2015"],
    });
    const states = [
      passed("EVTH-B1a", 1.3),
      passed("EVTH-B2a", 2.0),
      passed("EVTH-B3a", 1.7),
      passed("EVTH-B4b", 2.3),
      passed("EVTH-B5", 1.0),
      passed("EVTH-B6d", 2.7),
      passed("EVTH-B7", 1.3),
      passed("EVTH-B8", 1.3),
      passed("L100", 2.3),
      passed("L101", 1.0),
    ];
    const grade = overallGrade(degree, states, "withThesis+withoutThesis");
    // Evangelische Theologie 147,4 / 81 = 1,819… → 1,8; Wirtschaftswissenschaft (9 · 2,3 + 9 · 1,0) / 18 = 1,65 → 1,6; thesis 1,3.
    // Without grades in the Bildungswissenschaften the weights scale to 0,91: (0,43 · 1,8 + 0,43 · 1,6 + 0,05 · 1,3) / 0,91
    // = 1,527 / 0,91 = 1,678… → 1,6.
    expect(grade.parts?.filter((p) => p.mean !== null).map((p) => [p.part, p.mean])).toEqual([
      [0, 1.8],
      [1, 1.6],
      ["thesis", 1.3],
    ]);
    expect(grade.grade).toBe(1.6);
  });
});
