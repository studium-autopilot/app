/**
 * The Lehramt subjects Latein, Katholische Theologie, Informatik, NwT, Islamische Religionslehre and Italienisch with invented
 * students, a row per catalog: a complete plan passes with and without the thesis, a typical mistake leaves its block short, and a
 * small transcript gives the Fachnote worked out by hand (weights of the Besonderer Teil, one decimal cut, ungraded modules and the
 * thesis outside). No Orientierungsprüfung (AT B.Ed. § 6d). Composed degrees give the Gesamtnote; subjects the state bars from one degree can't be combined.
 */
import { describe, expect, it } from "vitest";
import { isModuleCode, moduleCodeInText } from "../../moduleCode";
import { catalogOf, degreeOf, partOptions, partSlot, partsWith } from "../catalog/degree";
import { BED_2015, MED_2018 } from "../catalog/frames/lehramt";
import { planForStart } from "../catalog/planForStart";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { certificateDeadline } from "../regulations/examDates";
import { examProcedureOf, studyRulesOf } from "../regulations/registry";
import { calendar, profile } from "../testFixtures";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";

const numbered = (prefix: string, numbers: readonly (number | string)[]) => numbers.map((n) => `${prefix}${n}`);
const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (grades: Readonly<Record<string, number | null>>): ModuleState[] =>
  Object.entries(grades).map(([code, grade]) => ({ code, status: "passed", ...(grade === null ? {} : { grade }) }));
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => b.block);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);

interface Subject {
  id: string;
  /** A complete subject without the thesis, and the thesis. */
  plan: readonly string[];
  thesis: string;
  /** The module a student leaves out, what they take instead, and the block that is then short. */
  mistake: { without: string; instead?: string; short: string };
  /** Grades (null: passed without one) and the Fachnote; the sum stands beside each row. */
  grades: Readonly<Record<string, number | null>>;
  fachnote: number;
}

const SUBJECTS: readonly Subject[] = [
  {
    id: "bed-latein-po2015",
    plan: ["LAT-GRI-BE-1", "LAT-BE-FD-1", ...numbered("LAT-BE-", [2, 3, 4, 5, 6, 7, 8, 9])],
    thesis: "LAT-BE-10",
    mistake: { without: "LAT-BE-7", short: "advanced" },
    grades: { "LAT-BE-2": null, "LAT-BE-5": 2.3, "LAT-BE-6": 1.0, "LAT-BE-7": 1.7, "LAT-BE-10": 1.0 },
    fachnote: 1.5, // (1 · 2,3 + 2 · 1,0 + 2 · 1,7) / 5 = 1,54
  },
  {
    id: "med-latein-po2018",
    plan: ["LAT-ME-FD", "LAT-ME-1", "LAT-ME-2"],
    thesis: "LAT-ME-3",
    mistake: { without: "LAT-ME-FD", short: "didactics" },
    grades: { "LAT-ME-FD": 1.0, "LAT-ME-1": 2.0, "LAT-ME-2": 3.0, "LAT-ME-3": 1.0 },
    fachnote: 2.1, // (6 · 1,0 + 11 · 2,0 + 11 · 3,0) / 28 = 2,178; by CP it would be 2,25
  },
  {
    id: "bed-katholische-theologie-po2015",
    plan: [...numbered("LOS ", [1, 2, 3, 4]), ...numbered("LHS ", [1, 2, 3, 4, "5.1", 6])],
    thesis: "LHS 7",
    mistake: { without: "LHS 4", instead: "LHS 5.2", short: "main" },
    grades: { "LOS 1": 3.0, "LOS 3": 1.3, "LOS 4": null, "LHS 1": 1.7, "LHS 7": 1.0 },
    fachnote: 1.8, // (6 · 3,0 + 9 · 1,3 + 9 · 1,7) / 24 = 1,875
  },
  {
    id: "med-katholische-theologie-po2018",
    plan: numbered("LMS ", [1, 2, 3, 4]),
    thesis: "LMS 5",
    mistake: { without: "LMS 1", short: "didactics" },
    grades: { "LMS 1": null, "LMS 2": 1.3, "LMS 4": 3.0, "LMS 5": 1.0 },
    fachnote: 1.9, // (9 · 1,3 + 6 · 3,0) / 15 = 1,98
  },
  {
    id: "bed-islamische-religionslehre-po2020",
    plan: numbered("ISL-B.Ed.-", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
    thesis: "ISL-B.Ed.-14",
    mistake: { without: "ISL-B.Ed.-13", short: "didactics" },
    grades: { "ISL-B.Ed.-1": 3.0, "ISL-B.Ed.-3": 1.3, "ISL-B.Ed.-5": 4.0, "ISL-B.Ed.-14": 1.0 },
    fachnote: 2.3, // (6 · 3,0 + 9 · 1,3 + 3 · 4,0) / 18 = 2,316
  },
  {
    id: "med-islamische-religionslehre-po2020",
    plan: numbered("ISL-M.Ed.-", [1, 2, 4, 5]),
    thesis: "ISL-M.Ed.-6",
    mistake: { without: "ISL-M.Ed.-4", short: "focus" },
    grades: { "ISL-M.Ed.-1": null, "ISL-M.Ed.-2": 1.0, "ISL-M.Ed.-5": 2.7, "ISL-M.Ed.-6": 4.0 },
    fachnote: 1.6, // (9 · 1,0 + 6 · 2,7) / 15 = 1,68
  },
  {
    id: "bed-informatik-po2021",
    plan: [...numbered("INFM", [1110, 1120, 1310, 2111, 2310, 2410, 2420]), ...numbered("INFL", ["01", "02", 10, 20])],
    thesis: "INFL30",
    mistake: { without: "INFL20", instead: "INFM1010", short: "elective" },
    grades: { INFM1110: 2.0, INFM1310: 3.0, INFL01: 1.0, INFL30: 1.0 },
    fachnote: 2.1, // (9 · 2,0 + 6 · 3,0 + 3 · 1,0) / 18 = 2,166
  },
  {
    id: "med-informatik-po2021",
    plan: ["INFL03", "INFL21", "INFL23"],
    thesis: "INFL31",
    mistake: { without: "INFL23", short: "electives" },
    grades: { INFL21: 2.3, INFL23: 1.0, INFL03: 3.0, INFL31: 1.0 },
    fachnote: 2.2, // (18 · 2,3 + 4 · 1,0 + 6 · 3,0) / 28 = 2,264
  },
  {
    id: "bed-nwt-po2025",
    plan: numbered("BNWT", ["01", "02", "03", "04", "05", "06", "07", "08", "09", 10, 11, 12]),
    thesis: "NWT-BA",
    mistake: { without: "BNWT03", instead: "BNWTE1", short: "physics" },
    grades: { BNWT04: null, BNWT05: 1.0, BNWT08: 2.7, "NWT-BA": 1.0 },
    fachnote: 2.4, // (3 · 1,0 + 15 · 2,7) / 18 = 2,416
  },
  {
    id: "bed-nwt-po2015",
    plan: numbered("NWT15-BNWT", ["01", "02", "04", "05", "06", "07", "08", "09", 10]),
    thesis: "NWT15-BA",
    mistake: { without: "NWT15-BNWT04", short: "sciences" },
    grades: { "NWT15-BNWT01": 1.0, "NWT15-BNWT06": 2.3, "NWT15-BA": 1.0 },
    fachnote: 1.9, // (6 · 1,0 + 15 · 2,3) / 21 = 1,928
  },
  {
    id: "med-nwt-po2025",
    plan: ["MNWT01", "MNWT02", "MNWT03"],
    thesis: "NWT-MA",
    mistake: { without: "MNWT03", short: "compulsory" },
    grades: { MNWT01: null, MNWT02: 1.0, MNWT03: 3.7, "NWT-MA": 1.0 },
    fachnote: 2.4, // (9 · 1,0 + 10 · 3,7) / 19 = 2,421
  },
  {
    id: "med-nwt-po2018",
    plan: ["MNWT11", "MNWT12", "MNWT13"],
    thesis: "NWT-MA",
    mistake: { without: "MNWT11", short: "compulsory" },
    grades: { MNWT11: null, MNWT12: 1.0, MNWT13: 2.0, "NWT-MA": 1.0 },
    fachnote: 1.6, // (6 · 1,0 + 10 · 2,0) / 16 = 1,625
  },
  {
    id: "bed-italienisch-po2022",
    plan: numbered("ITA_BE_", ["FWE", "L I", "L II", "S I", "S II", "P I", "P II", "P III", "FD", "L III", "S III K"]),
    thesis: "ITA_BE_BA",
    mistake: { without: "ITA_BE_FWE", short: "electives" },
    grades: { ITA_BE_FWE: null, "ITA_BE_L I": 1.0, ITA_BE_FD: 2.0, ITA_BE_BA: 3.0 },
    fachnote: 1.6, // (6 · 1,0 + 9 · 2,0) / 15 = 1,6
  },
  {
    id: "bed-italienisch-po2015",
    plan: numbered("ITA_BE_", [
      ...["LKW I", "LKW II", "LKW IIIa", "SW I", "SW II", "SW IIIb"],
      ...["SP I", "SP II", "SP III", "FD"],
    ]),
    thesis: "ITA_BE_BA",
    mistake: { without: "ITA_BE_SW IIIb", short: "focus" },
    grades: { "ITA_BE_LKW I": 4.0, "ITA_BE_LKW II": 3.0, ITA_BE_FD: 1.0, ITA_BE_BA: 1.0 },
    fachnote: 1.6, // LKW I outside: (1 · 9 · 3,0 + 2 · 9 · 1,0) / 27 = 1,666
  },
  {
    id: "med-italienisch-po2022",
    plan: numbered("ITA_MED_", ["FD", "L", "SK", "WV"]),
    thesis: "ITA_MED_MA",
    mistake: { without: "ITA_MED_SK", instead: "ITA_MED_S", short: "complement" },
    grades: { ITA_MED_FD: 3.0, ITA_MED_L: 2.0, ITA_MED_WV: 1.0, ITA_MED_MA: 4.0 },
    fachnote: 1.6, // (1 · 6 · 3,0 + 2 · 9 · 2,0 + 3 · 7 · 1,0) / 45 = 1,666
  },
];

describe.each(SUBJECTS)("$id", ({ id, plan, thesis, mistake, grades, fachnote }) => {
  const catalog = bundledCatalog(id);
  const [subject, thesisEcts] = id.startsWith("bed-") ? [81, 6] : [28, 15];

  it(`passes a complete plan with ${subject} CP, or ${subject + thesisEcts} with the thesis`, () => {
    const without = planCheck(catalog, planned(plan), [], "withoutThesis");
    expect(failing(without)).toEqual([]);
    expect(total(without)).toBe(subject);
    const withThesis = planCheck(catalog, planned([...plan, thesis]), [], "withThesis");
    expect(withThesis.ok).toBe(true);
    expect(total(withThesis)).toBe(subject + thesisEcts);
  });

  it(`is short without ${mistake.without}${mistake.instead ? `, ${mistake.instead} doesn't stand in for it` : ""}`, () => {
    const codes = [...plan.filter((code) => code !== mistake.without), ...(mistake.instead ? [mistake.instead] : [])];
    const modules = passed(Object.fromEntries(codes.map((code) => [code, 2.0])));
    const summary = ectsSummary(
      { catalog, calendar, profile: profile({ track: "withoutThesis" }), modules, courses: [] },
      "2027-03-01",
    );
    expect(summary.blocks.filter((b) => b.earned < b.min).map((b) => b.block)).toEqual([mistake.short]);
    expect(summary.orientation).toBeNull();
  });

  it("gives the Fachnote of the Besonderer Teil, cut to one decimal, ungraded modules and the thesis outside", () => {
    expect(overallGrade(catalog, passed(grades), "withThesis").grade).toBe(fachnote);
  });

  it("starts each module in a term it is offered", () => {
    const own = planForStart(catalog, { studyStart: "WS 2026/27", leaveSemesters: [] });
    const start = (code: string, recommended: number) =>
      Object.values(own.rules).map(({ modelPlan }) => {
        const semesters = modelPlan.flatMap((e) => (e.kind === "module" && e.code === code ? [e.studySemester] : []));
        return semesters.length > 0 ? Math.min(...semesters) : recommended;
      });
    for (const m of own.modules)
      for (const semester of [m.recommendedSemester, ...start(m.code, m.recommendedSemester)])
        expect(m.offered, `${m.code} in semester ${semester}`).toContain(semester % 2 === 1 ? "winter" : "summer");
  });

  it("knows its codes as module codes", () => {
    for (const m of catalog.modules) expect(isModuleCode(m.code), m.code).toBe(true);
  });
});

describe("one total grade per degree", () => {
  const degree = (first: string, second: string, thesisIn: string) => {
    const catalog = catalogOf({ programme: first, parts: [first, second] });
    const inFirst = catalog.tracks.find((t) => t.name.endsWith(`arbeit in ${thesisIn}`));
    if (!inFirst) throw new Error(`${first} carries no thesis`);
    return { catalog, track: inFirst.id };
  };

  it("weighs a B.Ed.'s Fachnoten 43 : 43 and the Bachelorarbeit 5 (AT § 21 Abs. 2)", () => {
    const { catalog, track } = degree("bed-latein-po2015", "bed-katholische-theologie-po2015", "Latein");
    const grade = overallGrade(
      catalog,
      passed({ "LAT-BE-5": 2.3, "LAT-BE-6": 1.0, "LAT-BE-7": 1.7, "LAT-BE-10": 3.0, "LOS 3": 2.7, "LHS 1": 2.0 }),
      track,
    );
    // Latein 1,54 → 1,5; Katholische Theologie (9 · 2,7 + 9 · 2,0) / 18 = 2,35 → 2,3; (43 · 1,5 + 43 · 2,3 + 5 · 3,0) / 91 = 1,960… → 1,9.
    expect(grade.parts?.flatMap((p) => p.mean ?? [])).toEqual([1.5, 2.3, 3]);
    expect(grade.grade).toBe(1.9);
  });

  it("weighs an M.Ed.'s Fachnoten 27 : 27 and the Masterarbeit 14 (AT § 21 Abs. 2)", () => {
    const { catalog, track } = degree("med-nwt-po2025", "med-informatik-po2021", "NwT");
    const grade = overallGrade(
      catalog,
      passed({ MNWT02: 1.0, MNWT03: 3.7, "NWT-MA": 1.0, INFL21: 2.3, INFL23: 1.0, INFL03: 3.0 }),
      track,
    );
    // NwT 2,4; Informatik 2,2; (27 · 2,4 + 27 · 2,2 + 14 · 1,0) / 68 = 138,2 / 68 = 2,032… → 2,0.
    expect(grade.parts?.flatMap((p) => p.mean ?? [])).toEqual([2.4, 2.2, 1]);
    expect(grade.grade).toBe(2);
  });
});

describe("combinations", () => {
  const partners = (id: string) => {
    const frame = id.startsWith("bed-") ? BED_2015 : MED_2018;
    const slot = partSlot(frame);
    if (!slot) throw new Error("a Lehramt degree has a second subject");
    return new Set(partOptions(frame, slot, [id]).map((p) => p.part?.subject));
  };
  const RELIGION = ["evangelische-theologie", "islamische-religionslehre", "katholische-theologie"];

  it("bars two religions and a religion with Philosophie/Ethik, from either side (RahmenVO-KM § 6 Abs. 5 S. 5)", () => {
    for (const id of ["bed-katholische-theologie-po2015", "med-katholische-theologie-po2018"])
      for (const barred of [...RELIGION, "philosophie"])
        expect(partners(id).has(barred), `${id} ${barred}`).toBe(false);
    for (const id of ["bed-islamische-religionslehre-po2020", "med-islamische-religionslehre-po2020"])
      for (const barred of [...RELIGION, "philosophie"])
        expect(partners(id).has(barred), `${id} ${barred}`).toBe(false);
    for (const id of ["bed-evangelische-theologie-po2015", "med-evangelische-theologie-po2018"])
      for (const barred of [...RELIGION, "philosophie"])
        expect(partners(id).has(barred), `${id} ${barred}`).toBe(false);
    for (const id of ["bed-philosophie-ethik-po2015", "bed-philosophie-ethik-po2026", "med-philosophie-ethik-po2026"])
      for (const barred of RELIGION) expect(partners(id).has(barred), `${id} ${barred}`).toBe(false);
  });

  it("leaves the second subject missing where a barred pair is stored, and the first with all it had", () => {
    const parts = ["bed-evangelische-theologie-po2015", "bed-philosophie-ethik-po2015"];
    const degree = degreeOf({ programme: parts[0] as string, parts });
    expect(degree?.missing).toEqual(["subject"]);
    expect(degree?.parts).toEqual([parts[0], "bed-bildungswissenschaften-po2015"]);
    expect(partsWith({ programme: parts[0] as string, parts }, parts[0])).toEqual(parts);
  });

  it("combines each of the six with the usual second subjects and with each other", () => {
    expect([...partners("bed-latein-po2015")]).toEqual(
      expect.arrayContaining(["geschichte", "katholische-theologie", "informatik", "nwt", "italienisch"]),
    );
    expect([...partners("bed-nwt-po2025")]).toEqual(
      expect.arrayContaining(["biologie", "chemie", "geographie", "physik"]),
    );
    expect([...partners("med-italienisch-po2022")]).toEqual(expect.arrayContaining(["franzoesisch", "latein"]));
  });
});

describe("exam rules of the departments", () => {
  const certificateBy = (id: string) => {
    const procedure = examProcedureOf(id);
    return procedure ? certificateDeadline(procedure, "2027-02-04") : undefined;
  };

  it("gives Informatik's certificate three working days and Islamische Religionslehre's one day, others no day of their own", () => {
    expect(certificateBy("bed-informatik-po2021")).toBe("2027-02-09");
    expect(certificateBy("med-informatik-po2021")).toBe("2027-02-09");
    expect(certificateBy("bed-islamische-religionslehre-po2020")).toBe("2027-02-05");
    expect(certificateBy("med-islamische-religionslehre-po2020")).toBe("2027-02-05");
    expect(certificateBy("bed-latein-po2015")).toBeNull();
  });

  it("asks the M.Ed.'s Masterarbeit the Schulpraxissemester, and NwT's its own modules of the PO", () => {
    for (const { id } of SUBJECTS.filter((s) => s.id.startsWith("med-")))
      expect(studyRulesOf(id)?.thesis?.admission?.wording, id).toContain("Schulpraxissemester");
    expect(studyRulesOf("med-nwt-po2025")?.thesis?.admission?.wording).toContain("MNWT01 und MNWT02");
    expect(studyRulesOf("med-nwt-po2018")?.thesis?.admission?.wording).toContain("MNWT11 und MNWT12");
  });

  it("names the modules NwT's Bachelorarbeit asks in PO 2015, whose ordinance has BNWT07 two semesters before the plan", () => {
    const admission = studyRulesOf("bed-nwt-po2015")?.thesis?.admission?.wording;
    for (const code of ["BNWT05", "BNWT06", "BNWT07", "drei aus BNWT01 bis BNWT04"]) expect(admission).toContain(code);
    expect(studyRulesOf("bed-nwt-po2025")?.thesis?.admission?.wording).toContain("bis zum 4. Semester");
  });
});

describe("module codes in text", () => {
  it("finds the printed codes, and leaves those a title could carry by chance to the student's own catalog", () => {
    expect(moduleCodeInText("LAT-BE-7 Lateinische Literatur")).toBe("LAT-BE-7");
    expect(moduleCodeInText("INFL01 Fachdidaktik Informatik I")).toBe("INFL01");
    expect(moduleCodeInText("ITA_BE_L III K Komplementärmodul")).toBe("ITA_BE_L III K");
    expect(moduleCodeInText("Ziehung LOS 1")).toBeNull();
    expect(moduleCodeInText("BNWT01 Energietechnik")).toBeNull();
  });
});
