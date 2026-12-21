/**
 * The Informatik department's Bachelor catalogs (Informatik, Medieninformatik, Bioinformatik, Kognitionswissenschaft) with
 * invented students: a complete plan passes, a typical mistake fails, a small transcript gives the Gesamtnote worked out by
 * hand (one decimal, cut), and the Orientierungsprüfung counts its modules. Every module but Informatik's übK choice is
 * compulsory, so there the mistakes are an off-scale grade and the wrong modules for the Orientierungsprüfung.
 */
import { describe, expect, it } from "vitest";
import bioJson from "../../../data/catalogs/bsc-bioinformatik-po2021.json";
import infoJson from "../../../data/catalogs/bsc-informatik-po2021.json";
import kogwisJson from "../../../data/catalogs/bsc-kognitionswissenschaft-po2022.json";
import medienJson from "../../../data/catalogs/bsc-medieninformatik-po2021.json";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { gradeGroups, overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog } from "./types";

const info = infoJson as unknown as ProgrammeCatalog;
const medien = medienJson as unknown as ProgrammeCatalog;
const bio = bioJson as unknown as ProgrammeCatalog;
const kogwis = kogwisJson as unknown as ProgrammeCatalog;

const planned = (code: string): ModuleState => ({ code, status: "planned" });
const passed = (code: string, grade?: number): ModuleState => ({
  code,
  status: "passed",
  ...(grade !== undefined ? { grade } : {}),
});
/** A graded course from the Studium Professionale, entered in the übK block. */
const uebkCourse = (ects: number): OwnCourse => ({
  id: "rhetorik",
  title: "Rhetorik",
  ects,
  passed: true,
  grade: 1.0,
  block: "uebk",
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const orientation = (catalog: ProgrammeCatalog, modules: ModuleState[]) =>
  ectsSummary({ catalog, calendar, profile: profile({ track: "standard" }), modules, courses: [] }, "2027-03-01")
    .orientation;

describe("B.Sc. Informatik", () => {
  const compulsory = [
    ...["INFM1010", "INFM1020", "INFM2010", "INFM2020"],
    ...[
      "INFM1110",
      "INFM1120",
      "INFM2111",
      "INFM2110",
      "INFM1310",
      "INFM2310",
      "INFM2320",
      "INFM2420",
      "INFM2410",
      "INFM3151",
      "INFM1510",
    ],
    ...["INFM3110", "INFM3310", "INFM3410", "INFM2510"],
    "INFM3999",
  ];

  it("passes 180 CP with the Studium Professionale", () => {
    const check = planCheck(info, [...compulsory, "INFM6110"].map(planned), [], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("passes with the Nebenfach module in place of the Studium Professionale", () => {
    expect(planCheck(info, [...compulsory, "INFM1710"].map(planned), [], "standard").ok).toBe(true);
  });

  it("fails with both 18-CP modules, and with neither", () => {
    const both = planCheck(info, [...compulsory, "INFM6110", "INFM1710"].map(planned), [], "standard");
    expect(failing(both)).toEqual(["uebk"]);
    expect(both.blocks.find((b) => b.block === "uebk")).toMatchObject({
      ects: 36,
      state: "over",
      count: { planned: 2, required: 1 },
    });
    expect(failing(planCheck(info, compulsory.map(planned), [], "standard"))).toEqual(["uebk"]);
  });

  it("averages the graded modules by CP and cuts after one decimal (BT § 16)", () => {
    // (9 · 2,3 + 9 · 1,7 + 6 · 1,0) / 24 = 42 / 24 = 1,75, cut to 1,7; the ungraded INFM6110 doesn't count.
    const transcript = [passed("INFM1010", 2.3), passed("INFM1110", 1.7), passed("INFM1310", 1.0), passed("INFM6110")];
    expect(overallGrade(info, transcript, "standard").grade).toBe(1.7);
  });

  it("counts INFM1110 or INFM1120 and INFM1010 or INFM1020 by the 3rd study semester (BT § 13)", () => {
    expect(orientation(info, [passed("INFM1110", 2.0)])).toMatchObject({ ects: 9, required: 18, met: false });
    expect(orientation(info, [passed("INFM1110", 2.0), passed("INFM1010", 3.0)])).toMatchObject({
      ects: 18,
      met: true,
    });
  });

  it("doesn't count two programming modules without a mathematics module as the Orientierungsprüfung", () => {
    // 18 ECTS, but none from INFM1010 or INFM1020: only the programming group's 9 count.
    for (const catalog of [info, medien, bio]) {
      expect(orientation(catalog, [passed("INFM1110", 2.0), passed("INFM1120", 2.0)]), catalog.id).toMatchObject({
        ects: 9,
        met: false,
      });
    }
    expect(orientation(bio, [passed("INFM1120", 2.0), passed("INFM1020", 1.7)])).toMatchObject({ ects: 18, met: true });
  });
});

describe("B.Sc. Medieninformatik", () => {
  const all = [
    ...["INFM1010", "INFM1020", "INFM2010"],
    ...["INFM1110", "INFM1120", "INFM2310", "INFM2420", "INFM2410", "INFM2111", "INFM2110"],
    ...["MEINFM3164", "MEINFM3171", "MEINFM3321", "MEINFM3143", "MEINFM3142", "MEINFM1510", "MEINFM3000"],
    ...["MEINFM2510", "MEINFM3210", "MEINFM3220"],
    "MEINFM6120",
    "MEINFM3999",
  ];

  it("passes the complete plan", () => {
    expect(planCheck(medien, all.map(planned), [], "standard").ok).toBe(true);
  });

  it("reports a grade off the BRPO scale instead of averaging it", () => {
    const result = overallGrade(medien, [passed("INFM1110", 2.5), passed("INFM1120", 2.0)], "standard");
    expect(result).toMatchObject({ grade: 2.0, invalid: ["INFM1110"] });
  });

  it("shares the Informatik modules' grades and the Orientierungsprüfung", () => {
    // (9 · 1,3 + 6 · 2,7) / 15 = 27,9 / 15 = 1,86, cut to 1,8.
    expect(
      overallGrade(medien, [passed("INFM1120", 1.3), passed("MEINFM3164", 2.7), passed("MEINFM6120")], "standard")
        .grade,
    ).toBe(1.8);
    expect(orientation(medien, [passed("INFM1020", 2.0), passed("INFM1120", 2.0)])).toMatchObject({
      ects: 18,
      met: true,
    });
  });

  it("leaves a graded course in the übK out of the Gesamtnote and the Zielnote (MHB S. 6, BT § 16)", () => {
    // The 1,0 of the Studium Professionale course changes nothing; the grade ends with 180 − 6 übK = 174 graded CP.
    expect(overallGrade(medien, [passed("INFM1120", 2.3)], "standard", [uebkCourse(6)]).grade).toBe(2.3);
    expect(gradeGroups(medien, [], "standard", [uebkCourse(6)])[0]).toMatchObject({ ects: 0, total: 174 });
  });
});

describe("B.Sc. Bioinformatik", () => {
  const all = [
    ...["INFM1010", "INFM1020", "INFM2010", "BIOINFM2021"],
    ...["INFM1110", "INFM1120", "INFM2420", "INFM2111", "INFM2410", "INFM2110"],
    ...["BIOINFM1110", "BIOINFM2110", "BIOINFM1510"],
    ...["BIOINFM1240", "BIOINFM1210", "BIOINFM1220", "BIOINFM1230"],
    ...["BIOINFM2510", "BIOINFM2710", "BIOINFM2210"],
    "BIOINFM6120",
    "BIOINFM3999",
  ];

  it("passes the complete plan", () => {
    expect(planCheck(bio, all.map(planned), [], "standard").ok).toBe(true);
  });

  it("doesn't count life-science modules towards the Orientierungsprüfung", () => {
    expect(orientation(bio, [passed("BIOINFM1240", 1.7), passed("BIOINFM1210", 2.0)])).toMatchObject({
      ects: 0,
      met: false,
    });
  });

  it("averages by CP and cuts after one decimal", () => {
    // (12 · 1,0 + 3 · 4,0) / 15 = 24 / 15 = 1,6.
    expect(overallGrade(bio, [passed("BIOINFM1240", 1.0), passed("BIOINFM1110", 4.0)], "standard").grade).toBe(1.6);
  });

  it("leaves a graded course in the übK out of the Gesamtnote and the Zielnote (MHB S. 6, BT § 16)", () => {
    // 180 − 9 übK = 171 graded CP.
    expect(overallGrade(bio, [passed("BIOINFM1240", 1.7)], "standard", [uebkCourse(9)]).grade).toBe(1.7);
    expect(gradeGroups(bio, [], "standard", [uebkCourse(9)])[0]).toMatchObject({ ects: 0, total: 171 });
  });
});

describe("B.Sc. Kognitionswissenschaft", () => {
  const all = [
    ...["KOGM1220", "KOGM1210", "KOGM2210", "KOGM2220", "KOGM3210", "KOGM3220"],
    ...["KOGM1310", "KOGM2310"],
    ...["INFM1110", "INFM1120", "INFM2420", "KOINFM3110"],
    ...["INFM1010", "INFM1020", "INFM2010"],
    ...["KOGM3410", "KOGM2510", "KOGM2710"],
    ...["KOGM2110", "KOGM3230", "KOÜBK3610"],
    "KOGM3999",
  ];

  it("passes the complete plan", () => {
    expect(planCheck(kogwis, all.map(planned), [], "standard").ok).toBe(true);
  });

  it("leaves KOGM3230 and KOÜBK3610 out of the Gesamtnote (BT § 13)", () => {
    // (12 · 2,0 + 9 · 1,7) / 21 = 39,3 / 21 = 1,871…, cut to 1,8; the 1,0 in the two excluded modules changes nothing.
    const transcript = [
      passed("KOGM1220", 2.0),
      passed("INFM1110", 1.7),
      passed("KOGM3230", 1.0),
      passed("KOÜBK3610", 1.0),
    ];
    expect(overallGrade(kogwis, transcript, "standard")).toMatchObject({ grade: 1.8, missing: [], invalid: [] });
  });

  it("counts the student's TCP courses for KOÜBK3610 and keeps their grades out of the Gesamtnote (BT § 13 S. 2)", () => {
    // MHB S. 33: any course of the university, graded or not; its grade doesn't count.
    const tcp: OwnCourse = { id: "spanisch", title: "Spanisch A1", ects: 9, passed: true, grade: 1.0, block: "uebk" };
    const data = { catalog: kogwis, calendar, profile: profile({ track: "standard" }), courses: [tcp] };
    const summary = ectsSummary({ ...data, modules: [passed("KOGM2110", 2.0)] }, "2027-03-01");
    expect(summary.courses).toEqual([{ block: "uebk", passed: 9, counted: 9, max: 9 }]);
    expect(summary.earned).toBe(18);
    // Once KOÜBK3610 itself is passed, it stands for the courses.
    expect(ectsSummary({ ...data, modules: [passed("KOÜBK3610")] }, "2027-03-01").earned).toBe(9);
    expect(overallGrade(kogwis, [passed("KOGM2110", 2.0), passed("KOGM3230")], "standard", [tcp]).grade).toBe(2.0);
    // 180 − 3 (KOGM3230) − 9 (KOÜBK3610) = 168 CP still to be graded.
    expect(gradeGroups(kogwis, [], "standard", [tcp])[0]).toMatchObject({ ects: 0, total: 168 });
  });

  it("needs INFM1110 and KOGM1210 by the 3rd study semester (BT § 11)", () => {
    expect(orientation(kogwis, [passed("KOGM1210", 2.0)])).toMatchObject({ ects: 6, required: 15, met: false });
    expect(orientation(kogwis, [passed("KOGM1210", 2.0), passed("INFM1120", 1.3)])).toMatchObject({
      ects: 6,
      met: false,
    });
    expect(orientation(kogwis, [passed("KOGM1210", 2.0), passed("INFM1110", 3.3)])).toMatchObject({
      ects: 15,
      met: true,
    });
  });
});
