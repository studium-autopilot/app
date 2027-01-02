/**
 * The Fachbereich Geowissenschaften's Bachelors and Masters (PO 2021) with invented students: a complete plan passes on every
 * Studienrichtung, a typical mistake fails, a whole transcript gives the Gesamtnote worked out by hand from BT § 12, and the days
 * that could harm a student (the modules of the first semesters, the last semester, withdrawal, retake) come from the ordinance.
 */
import { describe, expect, it } from "vitest";
import aegJson from "../../../data/catalogs/msc-applied-environmental-geoscience-po2021.json";
import bscGeoJson from "../../../data/catalogs/bsc-geowissenschaften-po2021.json";
import bscOekoJson from "../../../data/catalogs/bsc-geooekologie-po2021.json";
import bscUmweltJson from "../../../data/catalogs/bsc-umweltnaturwissenschaften-po2021.json";
import humanJson from "../../../data/catalogs/ma-humangeographie-global-studies-po2021.json";
import minorJson from "../../../data/catalogs/nf-geographie-po2021.json";
import physicalJson from "../../../data/catalogs/msc-physische-geographie-po2021.json";
import mscGeoJson from "../../../data/catalogs/msc-geowissenschaften-po2021.json";
import mscOekoJson from "../../../data/catalogs/msc-geooekologie-po2021.json";
import type { ModuleState } from "../plan/status";
import { retakeDeadline, withdrawalDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const bscGeo = bscGeoJson as unknown as ProgrammeCatalog;
const bscUmwelt = bscUmweltJson as unknown as ProgrammeCatalog;
const bscOeko = bscOekoJson as unknown as ProgrammeCatalog;
const mscGeo = mscGeoJson as unknown as ProgrammeCatalog;
const aeg = aegJson as unknown as ProgrammeCatalog;
const mscOeko = mscOekoJson as unknown as ProgrammeCatalog;

/** Every module of the track's fixed blocks. */
const fixed = (catalog: ProgrammeCatalog, track: string) =>
  (catalog.rules[track] as TrackRules).blocks.flatMap((b) => (b.pool.kind === "modules" ? b.pool.codes : []));
const course = (block: string, ects: number, grade?: number): OwnCourse => ({
  id: `${block}-${ects}`,
  title: `Kurs ${ects}`,
  ects,
  passed: true,
  block,
  ...(grade !== undefined ? { grade } : {}),
});
const check = (catalog: ProgrammeCatalog, track: string, chosen: readonly string[], courses: OwnCourse[] = []) =>
  planCheck(
    catalog,
    [...fixed(catalog, track), ...chosen].map((code) => ({ code, status: "planned" })),
    courses,
    track,
  );
const wrong = (result: ReturnType<typeof planCheck>) => [
  ...result.blocks.filter((b) => b.state !== "ok").map((b) => `${b.block} ${b.state}`),
  ...result.sums.filter((s) => !s.ok).map((s) => `${s.blocks.join("+")} ${s.ects} of ${s.min}`),
];

/** Passed modules with the grade given for their code, or else for their block. */
const transcript = (
  catalog: ProgrammeCatalog,
  track: string,
  grades: Record<string, number>,
  chosen: Record<string, number>,
): ModuleState[] => [
  ...(catalog.rules[track] as TrackRules).blocks.flatMap((block) =>
    block.pool.kind === "modules"
      ? block.pool.codes.map((code): ModuleState => {
          const grade = catalog.modules.find((m) => m.code === code)?.graded ? grades[block.id] : undefined;
          return { code, status: "passed", ...(grade !== undefined ? { grade } : {}) };
        })
      : [],
  ),
  ...Object.entries(chosen).map(([code, grade]): ModuleState => ({ code, status: "passed", grade })),
];

describe("the Geosciences Bachelors, PO 2021", () => {
  const BACHELORS = [
    { catalog: bscGeo, electives: ["B 501", "B 502", "B 504", "GEO 34"], first: 30 },
    { catalog: bscUmwelt, electives: ["B 504", "B 508", "UNW-B 516-6", "UNW-L 100"], first: 30 },
    { catalog: bscOeko, electives: ["B 504", "B 508", "GEO 34", "GOE-3010"], first: 36 },
  ];

  it("pass with every Pflichtmodul and 24 CP of electives, the department's or others", () => {
    for (const { catalog, electives } of BACHELORS) {
      expect(wrong(check(catalog, "standard", electives)), catalog.id).toEqual([]);
      const mixed = check(catalog, "standard", electives.slice(0, 2), [course("electiveOther", 12)]);
      expect(wrong(mixed), catalog.id).toEqual([]);
    }
  });

  it("fail with 18 CP of electives, and with 24 CP of the department's next to 6 CP of others", () => {
    for (const { catalog, electives } of BACHELORS) {
      expect(wrong(check(catalog, "standard", electives.slice(0, 3))), catalog.id).toEqual([
        "elective+electiveOther 18 of 24",
      ]);
      expect(wrong(check(catalog, "standard", electives, [course("electiveOther", 6)])), catalog.id).toEqual([
        "elective+electiveOther 30 of 24",
      ]);
    }
  });

  it("weigh the Abschlussmodul 40 % and the rest 60 %, B 101, B 102, B 103 and B 202 with half their CP (BT § 12)", () => {
    const grades = { scienceHalf: 3.0, science: 2.0, field: 2.0, thesis: 1.3 };
    // (30 / 2 · 3,0 + 84 · 2,0 + 24 · 1,0) / 123 = 237 / 123 = 1,9268; 0,6 · 1,9268 + 0,4 · 1,3 = 1,676, cut to 1,67.
    const geo = transcript(bscGeo, "standard", grades, { "B 501": 1.0, "B 502": 1.0, "B 504": 1.0, "GEO 34": 1.0 });
    expect(overallGrade(bscGeo, geo, "standard").grade).toBe(1.67);
    // 90 instead of 84 CP with full weight: 249 / 129 = 1,9302; 0,6 · 1,9302 + 0,4 · 1,7 = 1,838, cut to 1,83.
    const rest = { ...grades, thesis: 1.7 };
    const umwelt = transcript(bscUmwelt, "standard", rest, { "B 504": 1.0, "B 508": 1.0, "UNW-L 100": 1.0 });
    expect(overallGrade(bscUmwelt, umwelt, "standard", [course("electiveOther", 6, 1.0)]).grade).toBe(1.83);
    const oeko = transcript(bscOeko, "standard", rest, { "B 504": 1.0, "B 508": 1.0, "GEO 34": 1.0, "GOE-3010": 1.0 });
    expect(overallGrade(bscOeko, oeko, "standard").grade).toBe(1.83);
    // 0,6 · 3,0 + 0,4 · 1,0 = 2,2 exactly: a rounded factor would cut it to 2,19.
    const even = { scienceHalf: 3.0, science: 3.0, field: 3.0, thesis: 1.0 };
    for (const { catalog } of BACHELORS) {
      const states = transcript(catalog, "standard", even, {});
      const grade = overallGrade(catalog, states, "standard", [course("electiveOther", 24, 3.0)]);
      expect(grade.grade, catalog.id).toBe(2.2);
    }
  });

  it("ask for the ordinance's modules by the end of the 3rd semester, all of them (BT § 8)", () => {
    for (const { catalog, first } of BACHELORS) {
      const rule = catalog.rules["standard"]?.orientation;
      const modules = (rule?.modules ?? []).map((code): ModuleState => ({ code, status: "passed", grade: 2.0 }));
      const orientation = (states: readonly ModuleState[]) =>
        ectsSummary(
          { catalog, calendar, profile: profile({ track: "standard" }), modules: states, courses: [] },
          "2027-03-01",
        ).orientation;
      expect(rule?.deadlineStudySemester, catalog.id).toBe(3);
      expect(orientation(modules), catalog.id).toMatchObject({ kind: "moduleDeadline", ects: first, met: true });
      expect(orientation(modules.slice(1)), catalog.id).toMatchObject({ required: first, met: false });
    }
  });
});

describe("M.Sc. Geowissenschaften, PO 2021", () => {
  const ELECTIVES = ["M 201", "M 202", "M 203", "M 205", "M 206", "M 207", "M 208"];

  it("passes on every Studienrichtung, without one with any three of their modules", () => {
    for (const track of ["geophysics", "mineralogy", "paleontology"])
      expect(wrong(check(mscGeo, track, ELECTIVES)), track).toEqual([]);
    expect(wrong(check(mscGeo, "none", ["M 301", "M 405", "M 308", ...ELECTIVES]))).toEqual([]);
  });

  it("fails without a Studienrichtung when only two of their modules are chosen", () => {
    expect(wrong(check(mscGeo, "none", ["M 301", "M 405", ...ELECTIVES]))).toEqual(["broad under"]);
  });

  it("averages all graded modules by CP; M 101 and M 103 have no grade", () => {
    const states = transcript(
      mscGeo,
      "geophysics",
      { core: 2.0, spec: 1.7, thesis: 1.0 },
      { "M 201": 1.3, "M 202": 1.3, "M 203": 1.3, "M 205": 1.3, "M 206": 2.7, "M 207": 2.7, "M 208": 2.7 },
    );
    // (18 · 2,0 + 18 · 1,7 + 24 · 1,3 + 18 · 2,7 + 30 · 1,0) / 108 = 176,4 / 108 = 1,633, cut to 1,63.
    const grade = overallGrade(mscGeo, states, "geophysics");
    expect(grade.grade).toBe(1.63);
    expect(grade.missing).toEqual([]);
  });
});

describe("M.Sc. Applied & Environmental Geoscience, PO 2021", () => {
  const ELECTIVES = ["M 206", "M 208", "M 209", "M 210", "M 211", "M 213", "M 214"];

  it("passes on every track; Environmental Chemistry also takes one of M 242 and M 222", () => {
    expect(wrong(check(aeg, "physics", ELECTIVES))).toEqual([]);
    expect(wrong(check(aeg, "hydrogeology", ELECTIVES))).toEqual([]);
    expect(wrong(check(aeg, "chemistry", ["M 242", ...ELECTIVES]))).toEqual([]);
    expect(wrong(check(aeg, "chemistry", ELECTIVES))).toEqual(["specModeling under"]);
  });
});

describe("M.Sc. Geoökologie, PO 2021", () => {
  const ELECTIVES = ["M 201", "M 202", "M 203", "M 205", "M 206"];

  it("passes on every Studienrichtung; Biogeosciences needs 6 CP of Biology among its electives", () => {
    expect(wrong(check(mscOeko, "ecology", [...ELECTIVES, "M 208"]))).toEqual([]);
    expect(wrong(check(mscOeko, "chemistry", [...ELECTIVES, "M 208"]))).toEqual([]);
    expect(wrong(check(mscOeko, "biogeoscience", [...ELECTIVES, "GOE-3012"]))).toEqual([]);
    expect(wrong(check(mscOeko, "biogeoscience", ELECTIVES, [course("electivesOther", 6)]))).toEqual([
      "electivesBiology under",
    ]);
  });
});

describe("the modules the Geosciences programmes share", () => {
  it("have the same CP, grading, terms and exam in each", () => {
    const facts = new Map<string, unknown>();
    for (const catalog of [bscGeo, bscUmwelt, bscOeko, mscGeo, aeg, mscOeko])
      for (const { code, ects, graded, offered, assessment } of catalog.modules) {
        const own = { ects, graded, offered, assessment };
        expect(own, `${catalog.id} ${code}`).toEqual(facts.get(code) ?? own);
        facts.set(code, own);
      }
  });

  it("recommend M 246 from the 3rd semester on, as its handbook sheets do", () => {
    for (const catalog of [mscGeo, aeg, mscOeko])
      expect(catalog.modules.find((m) => m.code === "M 246")?.recommendedSemester, catalog.id).toBe(3);
  });
});

describe("the terms of the nine catalogs", () => {
  const geography = [physicalJson, humanJson, minorJson] as unknown as ProgrammeCatalog[];
  const offeredIn = (studySemester: number) => (studySemester % 2 === 1 ? "winter" : "summer");

  it("plan a module only in a term it is offered in; GEO 83 alone follows a handbook that contradicts itself", () => {
    const wrongTerm = [bscGeo, bscUmwelt, bscOeko, mscGeo, aeg, mscOeko, ...geography].flatMap((catalog) => {
      const planned = Object.values(catalog.rules).flatMap((rules) =>
        rules.modelPlan.flatMap((e) => (e.kind === "module" ? [{ code: e.code, semester: e.studySemester }] : [])),
      );
      const recommended = catalog.modules.map((m) => ({ code: m.code, semester: m.recommendedSemester }));
      return [...planned, ...recommended]
        .filter(
          ({ code, semester }) => !catalog.modules.find((m) => m.code === code)?.offered.includes(offeredIn(semester)),
        )
        .map(({ code, semester }) => `${catalog.id} ${code} ${semester}`);
    });
    expect(wrongTerm).toEqual(["ma-humangeographie-global-studies-po2021 GEO 83 2"]);
  });
});

describe("the Geosciences' deadlines", () => {
  it("end a Bachelor after the 9th semester and a Master after the 7th (BT § 11)", () => {
    for (const [catalogs, last] of [
      [[bscGeo, bscUmwelt, bscOeko], 9],
      [[mscGeo, aeg, mscOeko], 7],
    ] as const)
      for (const catalog of catalogs) {
        expect(studyRulesOf(catalog.id)?.allExamsBy?.studySemester, catalog.id).toBe(last);
        for (const [track, rules] of Object.entries(catalog.rules))
          expect(rules.maxStudySemesters, `${catalog.id} ${track}`).toBe(last);
      }
  });

  it("let a student withdraw one working day before a Klausur, six before an oral exam, over Easter too", () => {
    for (const [catalog, part] of [
      [bscGeo, "brpo2021-uni"],
      [bscUmwelt, "brpo2021-uni"],
      [bscOeko, "brpo2021-uni"],
      [mscGeo, "mrpo2021-uni"],
      [aeg, "mrpo2021-uni"],
      [mscOeko, "mrpo2021-uni"],
    ] as const) {
      const procedure = examProcedureOf(catalog.id);
      if (!procedure) throw new Error(`${catalog.id} has no general part`);
      expect(procedure.id, catalog.id).toBe(part);
      // Monday 8 February 2027: the Friday before, and the Friday of the week before that.
      expect(withdrawalDeadline(procedure, "2027-02-08", "written"), catalog.id).toBe("2027-02-05");
      expect(withdrawalDeadline(procedure, "2027-02-08", "oral"), catalog.id).toBe("2027-01-29");
      // Tuesday 30 March 2027, after Good Friday and Easter Monday: Maundy Thursday, and the Thursday a week earlier.
      expect(withdrawalDeadline(procedure, "2027-03-30", "written"), catalog.id).toBe("2027-03-25");
      expect(withdrawalDeadline(procedure, "2027-03-30", "oral"), catalog.id).toBe("2027-03-18");
      expect(retakeDeadline(procedure, "WS 2026/27"), catalog.id).toBe("WS 2027/28");
    }
  });
});
