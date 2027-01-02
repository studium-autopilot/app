/**
 * The Hector-Institut's programmes and the M.Sc. Schulpsychologie with invented students: a complete plan passes, a typical
 * mistake fails, and a small transcript gives the Gesamtnote worked out by hand, under each PO.
 */
import { describe, expect, it } from "vitest";
import b19Json from "../../../data/catalogs/bsc-empirische-bildungsforschung-und-paedagogische-psychologie-po2019.json";
import b25Json from "../../../data/catalogs/bsc-empirische-bildungsforschung-und-paedagogische-psychologie-po2025.json";
import s21Json from "../../../data/catalogs/ma-schulmanagement-und-leadership-po2021.json";
import s25Json from "../../../data/catalogs/ma-schulmanagement-und-leadership-po2025.json";
import m22Json from "../../../data/catalogs/msc-empirische-bildungsforschung-und-paedagogische-psychologie-po2022.json";
import m25Json from "../../../data/catalogs/msc-empirische-bildungsforschung-und-paedagogische-psychologie-po2025.json";
import p21Json from "../../../data/catalogs/msc-schulpsychologie-po2021.json";
import p24Json from "../../../data/catalogs/msc-schulpsychologie-po2024.json";
import { defaultPo, familyOf, poChoices } from "../catalog/poChoice";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { overallGrade } from "./grade";
import { allPlanned, asAdditional, failing, passed, startsInTerm } from "./educationTestPlans";
import type { ProgrammeCatalog } from "./types";

const b19 = b19Json as unknown as ProgrammeCatalog;
const b25 = b25Json as unknown as ProgrammeCatalog;
const m22 = m22Json as unknown as ProgrammeCatalog;
const m25 = m25Json as unknown as ProgrammeCatalog;
const s21 = s21Json as unknown as ProgrammeCatalog;
const s25 = s25Json as unknown as ProgrammeCatalog;
const p21 = p21Json as unknown as ProgrammeCatalog;
const p24 = p24Json as unknown as ProgrammeCatalog;
const TODAY = "2027-01-02";

describe("every plan of the Hector-Institut and of Schulpsychologie", () => {
  it("starts no module in a term it isn't offered in", () => {
    for (const catalog of [b19, b25, m22, m25, s21, s25, p21, p24])
      expect(startsInTerm(catalog), catalog.id).toEqual([]);
  });
});

describe("B.Sc. Empirische Bildungsforschung und Pädagogische Psychologie", () => {
  it("passes with every module planned, under either PO", () => {
    expect(failing(b25, allPlanned(b25))).toEqual([]);
    expect(failing(b19, allPlanned(b19))).toEqual([]);
  });

  it("misses an area with one of its modules marked as a Zusatzleistung", () => {
    expect(failing(b25, asAdditional(allPlanned(b25), "BEBPP-12"))).toEqual([["interdisciplinary", "under"]]);
    expect(failing(b19, asAdditional(allPlanned(b19), "BEBPP19-10"))).toEqual([["interdisciplinary", "under"]]);
  });

  it("weights the thesis module 20 % and the other graded modules 80 % by their CP (PO 2025)", () => {
    const transcript = [
      passed("BEBPP-1", 1.7),
      passed("BEBPP-5", 2.3),
      passed("BEBPP-11"),
      passed("BEBPP-18"),
      passed("BEBPP-19", 1.3),
    ];
    // 0,2 · 1,3 + 0,8 · (12 · 1,7 + 9 · 2,3) / 21 = 0,26 + 0,8 · 1,95714 = 1,8257, cut to 1,82.
    expect(overallGrade(b25, transcript, "standard")).toMatchObject({ grade: 1.82, missing: [] });
  });

  it("counts a grade entered for a Wahlpflichtmodul of the PO 2019, whose sources leave its grading open", () => {
    const transcript = [passed("BEBPP19-1", 1.7), passed("BEBPP19-9", 2.3), passed("BEBPP19-15", 1.0)];
    // 0,2 · 1,0 + 0,8 · (12 · 1,7 + 12 · 2,3) / 24 = 0,2 + 0,8 · 2,0 = 1,8.
    expect(overallGrade(b19, transcript, "standard").grade).toBe(1.8);
    expect(studyRulesOf(b19.id)?.grade.unconfirmed).toBe(true);
  });

  it("dates a withdrawal 1 working day before a Klausur and 6 before an oral exam under the PO 2019's own general part", () => {
    const at2019 = examProcedureOf(b19.id);
    // Thursday 11.02.2027.
    expect(at2019 && withdrawalDeadline(at2019, "2027-02-11", "written")).toBe("2027-02-10");
    expect(at2019 && withdrawalDeadline(at2019, "2027-02-11", "oral")).toBe("2027-02-03");
    // The first retake by the semester after next, the second two semesters after the last one the first could fall in.
    expect(at2019?.retake.withinSemesters).toEqual([2, 4]);
    expect(at2019 && retakeDeadline(at2019, "WS 2026/27")).toBe("WS 2027/28");
  });
});

describe("M.Sc. Empirische Bildungsforschung und Pädagogische Psychologie", () => {
  const plan = allPlanned(m25, "MEBPP-07-A");

  it("takes one of Forschendes Lernen 3 and Vertiefung Forschungsmethoden under the PO 2025", () => {
    expect(failing(m25, plan)).toEqual([]);
    expect(failing(m25, allPlanned(m25))).toEqual([["specialisation", "over"]]);
    expect(failing(m25, allPlanned(m25, "MEBPP-07-A", "MEBPP-07-B"))).toEqual([["specialisation", "under"]]);
  });

  it("passes the PO 2022 with every module, and misses its thesis as a Zusatzleistung", () => {
    expect(failing(m22, allPlanned(m22))).toEqual([]);
    expect(failing(m22, asAdditional(allPlanned(m22), "MEBPP22-11"))).toEqual([["thesis", "under"]]);
  });

  it("weights every graded module by its CP, the thesis with the PO's own number", () => {
    // (6 · 1,7 + 9 · 2,0 + 30 · 1,3) / 45 = 67,2 / 45 = 1,4933, cut to 1,49.
    const po25 = [passed("MEBPP-01", 1.7), passed("MEBPP-07-B", 2.0), passed("MEBPP-08"), passed("MEBPP-11", 1.3)];
    expect(overallGrade(m25, po25, "standard").grade).toBe(1.49);
    // (6 · 1,7 + 9 · 2,0 + 27 · 1,3) / 42 = 63,3 / 42 = 1,5071, cut to 1,5.
    const po22 = [
      passed("MEBPP22-01", 1.7),
      passed("MEBPP22-05", 2.0),
      passed("MEBPP22-08"),
      passed("MEBPP22-11", 1.3),
    ];
    expect(overallGrade(m22, po22, "standard").grade).toBe(1.5);
  });
});

describe("M.A. Schulmanagement und Leadership", () => {
  it("passes the 60 CP with every module, one of 6a and 6b under the PO 2021", () => {
    expect(failing(s25, allPlanned(s25))).toEqual([]);
    for (const other of ["SML21-6a", "SML21-6b"]) expect(failing(s21, allPlanned(s21, other))).toEqual([]);
    expect(failing(s21, allPlanned(s21))).toEqual([["elective", "over"]]);
  });

  it("weights every graded module by its CP and leaves the Praktikum out", () => {
    // (6 · 1,7 + 15 · 1,3) / 21 = 29,7 / 21 = 1,4142, cut to 1,41.
    const transcript = [passed("SML-1", 1.7), passed("SML-8"), passed("SML-9", 1.3)];
    expect(overallGrade(s25, transcript, "standard").grade).toBe(1.41);
    expect(overallGrade(s21, [passed("SML21-6a", 1.7), passed("SML21-9", 1.3)], "standard").grade).toBe(1.41);
  });
});

describe("M.Sc. Schulpsychologie", () => {
  it("passes with every module, and misses the Fokus with the Leistungsdiagnostik as a Zusatzleistung", () => {
    for (const [catalog, focus] of [
      [p24, "SPSY-M6"],
      [p21, "SPSY21-M6"],
    ] as const) {
      expect(failing(catalog, allPlanned(catalog)), catalog.id).toEqual([]);
      expect(failing(catalog, asAdditional(allPlanned(catalog), focus)), catalog.id).toEqual([["focus", "under"]]);
    }
  });

  it("counts Modul 4 only under the PO 2021, where it may be graded", () => {
    const transcript = (prefix: string) => [
      passed(`${prefix}-M1`, 1.7),
      passed(`${prefix}-M3`),
      passed(`${prefix}-M4`, 2.0),
      passed(`${prefix}-M11`, 1.3),
    ];
    // (9 · 1,7 + 9 · 2,0 + 30 · 1,3) / 48 = 72,3 / 48 = 1,50625, cut to 1,5.
    expect(overallGrade(p21, transcript("SPSY21"), "standard").grade).toBe(1.5);
    // (9 · 1,7 + 30 · 1,3) / 39 = 54,3 / 39 = 1,3923, cut to 1,39.
    expect(overallGrade(p24, transcript("SPSY"), "standard").grade).toBe(1.39);
    expect(studyRulesOf(p21.id)?.grade.unconfirmed).toBe(true);
    expect(studyRulesOf(p24.id)?.grade.unconfirmed).toBeUndefined();
  });

  it("follows the department's certificate deadline, as the other programmes of the Fachbereich", () => {
    expect(examProcedureOf(p24.id)?.illness.certificate).toMatchObject({ calendarDays: 3 });
  });
});

describe("their POs by study start", () => {
  it.each([
    ["bsc-empirische-bildungsforschung-und-paedagogische-psychologie", "SS 2026", "po2019", "WS 2026/27", "po2025"],
    ["msc-empirische-bildungsforschung-und-paedagogische-psychologie", "SS 2026", "po2022", "WS 2026/27", "po2025"],
    ["ma-schulmanagement-und-leadership", "SS 2026", "po2021", "WS 2026/27", "po2025"],
    ["msc-schulpsychologie", "SS 2024", "po2021", "WS 2024/25", "po2024"],
  ] as const)("%s: %s is under %s, %s under %s", (family, before, oldPo, after, newPo) => {
    const one = familyOf(`${family}-${newPo}`);
    if (!one) throw new Error(family);
    expect(defaultPo(one, before, TODAY)).toBe(`${family}-${oldPo}`);
    expect(poChoices(one, before, TODAY)).toHaveLength(2);
    expect(defaultPo(one, after, TODAY)).toBe(`${family}-${newPo}`);
    expect(poChoices(one, after, TODAY)).toHaveLength(1);
  });
});
