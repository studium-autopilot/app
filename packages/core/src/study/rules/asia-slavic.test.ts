/**
 * Japanologie, Sinologie, Koreanistik (M.A.), Politik und Gesellschaft Ostasiens, Slavistik and Chinesisch and Russisch for
 * teaching, with invented students: a complete plan passes on every track, a typical mistake fails, and a transcript gives the
 * Fachnote or Gesamtnote worked out by hand from each programme's ordinance.
 */
import { describe, expect, it } from "vitest";
import { catalogOf } from "../catalog/degree";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { calendar, profile } from "../testFixtures";
import { ectsSummary, type OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";
import type { ProgrammeCatalog, TrackRules } from "./types";

const own = (ects: number): OwnCourse => ({ id: "own", title: "own", ects, passed: true, block: "keySkills" });
const codes = (prefix: string, ...numbers: (string | number)[]) => numbers.map((n) => `${prefix}${n}`);

/** Every part and track with the modules a student chooses; the fixed blocks' modules are added. */
const PLANS: readonly (readonly [id: string, track: string, chosen: readonly string[], courses?: OwnCourse[]])[] = [
  ["hf-japanologie-po2020", "standard", codes("JP-BA-", 14, 15, 18, 19)],
  ["nf-japanologie-po2020", "standard", []],
  ["ma-japanologie-po2020", "standard", codes("JP-MA-", 30, 32, 36, 38, 41)],
  ["ma-japanologie-po2020", "digitalHumanities", codes("JP-MA-", 30, 32, 36)],
  ["hf-sinologie-po2020", "standard", [], [own(12)]],
  ["hf-sinologie-berufspraktisch-po2020", "standard", [], [own(9)]],
  ["hf-sinologie-berufspraktisch-po2020", "economics", ["B320", "B330B", "B321"], [own(9)]],
  ["nf-sinologie-po2020", "standard", ["SIN-BA3-18"]],
  ["ma-sinologie-po2020", "modern", codes("SIN-MA-", 5, 11)],
  ["ma-sinologie-po2020", "premodern", codes("SIN-MA-", 6, 8, 9)],
  ["ma-sinologie-po2020", "digitalHumanities", codes("SIN-MA-", 5, 10)],
  ["ma-sinologie-po2020", "economics", ["SIN-MA-5", "SIN-MA-8", "B110", "B130", "E130", "S100", "S110"]],
  ["ma-politik-und-gesellschaft-ostasiens-po2020", "standard", codes("PGO-MA-", 3, 6.1, 6.2, 7.1, 7.8, 7.12, 8)],
  ["bed-chinesisch-po2020", "withoutThesis", []],
  ["bed-chinesisch-po2020", "withThesis", []],
  ["med-chinesisch-po2020", "withoutThesis", []],
  ["med-chinesisch-po2020", "withThesis", []],
  ["ma-koreanistik-po2019", "standard", []],
  ["ma-koreanistik-po2019", "makes", []],
  ["hf-slavistik-po2012", "standard", codes("SLA_BA_", "08_a", "09_b"), [own(21)]],
  ["hf-slavistik-po2026", "standard", codes("SLA_BA_", "07_a", "08_a", "09_b"), [own(21)]],
  ["nf-slavistik-po2012", "standard", []],
  ["nf-slavistik-po2026", "standard", ["SLA_BA_07_a"]],
  ["ma-slavistik-po2023", "literature", ["SLA_MA_04"]],
  ["ma-slavistik-po2023", "linguistics", ["SLA_MA_08"]],
  ["ma-slavistik-po2023", "germanPolish", []],
  ["bed-russisch-po2015", "withoutThesis", ["RU_Be_09"]],
  ["bed-russisch-po2015", "withThesis", ["RU_Be_10"]],
  ["med-russisch-po2018", "withoutThesis", codes("RU-Me-", 1, 5)],
  ["med-russisch-po2018", "withThesis", codes("RU-Me-", 2, 4)],
];
const IDS = [...new Set(PLANS.map(([id]) => id))];

const trackRules = (id: string, track: string) => bundledCatalog(id).rules[track] as TrackRules;
const fixed = (id: string, track: string) =>
  trackRules(id, track).blocks.flatMap((b) => (b.pool.kind === "modules" ? b.pool.codes : []));
const check = (id: string, track: string, chosen: readonly string[], courses: readonly OwnCourse[] = []) =>
  planCheck(
    bundledCatalog(id),
    [...fixed(id, track), ...chosen].map((code): ModuleState => ({ code, status: "planned" })),
    courses,
    track,
  )
    .blocks.filter((b) => b.state !== "ok")
    .map((b) => `${b.block} ${b.state}`);
const ectsOf = (catalog: ProgrammeCatalog, code: string) => catalog.modules.find((m) => m.code === code)?.ects ?? 0;

const passed = (grades: Record<string, number>) =>
  Object.entries(grades).map(([code, grade]): ModuleState => ({ code, status: "passed", grade }));
const graded = (prefix: string, grades: Record<string, number>) =>
  Object.fromEntries(Object.entries(grades).map(([n, grade]) => [`${prefix}${n}`, grade]));
const gradeOf = (id: string, track: string, grades: Record<string, number>) =>
  overallGrade(bundledCatalog(id), passed(grades), track).grade;
const MINOR_BWL = { B110: 2.0, S100: 1.3 };
/** The Fachnoten and the Gesamtnote of a Hauptfach with an invented Nebenfach BWL of 12 CP at 1,65. */
const withBwl = (id: string, grades: Record<string, number>) => {
  const degree = catalogOf({ programme: id, parts: [id, "nf-bwl-po2023"] });
  const result = overallGrade(degree, passed({ ...grades, ...MINOR_BWL }), "standard");
  return [...(result.parts ?? []).map((p) => p.mean), result.grade];
};

describe("a complete plan", () => {
  for (const [id, track, chosen, courses = []] of PLANS)
    it(`passes: ${id}, ${track}`, () => {
      expect(check(id, track, chosen, courses)).toEqual([]);
      const ects = [...fixed(id, track), ...chosen].reduce(
        (total, code) => total + ectsOf(bundledCatalog(id), code),
        courses.reduce((total, c) => total + c.ects, 0),
      );
      // The PO of 2026 names the überfachliche Kompetenzen as a module, which stands for the student's own courses.
      expect(ects).toBe(trackRules(id, track).totalEcts);
    });

  it("covers every track of every one of them", () => {
    expect(IDS).toHaveLength(18);
    for (const id of IDS)
      expect(PLANS.filter((p) => p[0] === id).map((p) => p[1])).toEqual(Object.keys(bundledCatalog(id).rules));
  });

  it("holds a module only in a term it is offered in, and first where the handbook's plan has it", () => {
    const wrong = IDS.flatMap((id) => {
      const catalog = bundledCatalog(id);
      const planned = Object.values(catalog.rules).flatMap((rules) =>
        rules.modelPlan.flatMap((e) => (e.kind === "module" ? [{ code: e.code, semester: e.studySemester }] : [])),
      );
      return catalog.modules.flatMap(({ code, offered, recommendedSemester }) => {
        const first = Math.min(...planned.filter((p) => p.code === code).map((p) => p.semester), Infinity);
        const fits = offered.includes(recommendedSemester % 2 === 1 ? "winter" : "summer");
        return fits && (first === Infinity || first === recommendedSemester) ? [] : [`${id} ${code}`];
      });
    });
    expect(wrong).toEqual([]);
  });

  it("grades every module but those the ordinances and handbooks leave ungraded", () => {
    const ungraded = (id: string) => bundledCatalog(id).modules.flatMap((m) => (m.graded ? [] : [m.code]));
    expect(Object.fromEntries(IDS.map((id) => [id, ungraded(id)] as const).filter(([, list]) => list.length))).toEqual({
      "hf-japanologie-po2020": codes("JP-BA-", "04", 13, 18, 19),
      "ma-japanologie-po2020": codes("JP-MA-", 34, 35, 40),
      "hf-sinologie-po2020": ["SIN-BA4-1"],
      "hf-sinologie-berufspraktisch-po2020": codes("SIN-BA4-", 1, 4, 5, 7),
      "ma-politik-und-gesellschaft-ostasiens-po2020": codes("PGO-MA-", 7.12, 11),
      "ma-koreanistik-po2019": ["KOR-MA-05", "MAKES-03"],
      "hf-slavistik-po2012": ["SLA_BA_10"],
      "hf-slavistik-po2026": ["SLA_BA_10", "SLA26-SLA_BA_11"],
      "nf-slavistik-po2012": ["SLA_BA_10"],
      "nf-slavistik-po2026": ["SLA_BA_10"],
      "ma-slavistik-po2023": codes("SLA_MA_", "09", "C03", "C09"),
    });
  });
});

describe("a typical mistake fails", () => {
  it("in Japanologie: one Vertiefungsmodul, no überfachliche Kompetenzen, four areas in the M.A.", () => {
    expect(check("hf-japanologie-po2020", "standard", codes("JP-BA-", 14, 18, 19))).toEqual(["specialisation under"]);
    // Without the modules in Kyōto the 24 CP have to come from elsewhere: each block alone asks for none, their sum does.
    const catalog = bundledCatalog("hf-japanologie-po2020");
    const states = [...fixed(catalog.id, "standard"), "JP-BA-14", "JP-BA-15"].map((code): ModuleState => ({
      code,
      status: "planned",
    }));
    expect(planCheck(catalog, states, [], "standard").ok).toBe(false);
    expect(planCheck(catalog, states, [own(24)], "standard").ok).toBe(true);
    expect(check("ma-japanologie-po2020", "standard", codes("JP-MA-", 30, 32, 36, 38))).toEqual(["areas under"]);
  });

  it("in Sinologie: the economics window half filled, one methods module too few, two pre-modern ones in the modern track", () => {
    expect(check("hf-sinologie-berufspraktisch-po2020", "economics", ["B320"], [own(9)])).toEqual(["economics under"]);
    expect(check("nf-sinologie-po2020", "standard", [])).toEqual(["elective under"]);
    expect(check("ma-sinologie-po2020", "modern", codes("SIN-MA-", 8, 9))).toEqual([
      "methods under",
      "specialisation2 under",
    ]);
  });

  it("in Politik und Gesellschaft Ostasiens: one region instead of two", () => {
    expect(
      check("ma-politik-und-gesellschaft-ostasiens-po2020", "standard", codes("PGO-MA-", 3, 6.1, 7.1, 7.2, 8)),
    ).toEqual(["regional under"]);
  });

  it("in Slavistik and Russisch: no language focus under the PO of 2026, no specialisation for teaching", () => {
    expect(check("hf-slavistik-po2026", "standard", codes("SLA_BA_", "08_a", "09_b"), [own(21)])).toEqual([
      "languageFocus under",
    ]);
    expect(check("ma-slavistik-po2023", "literature", [])).toEqual(["byPriorKnowledge under"]);
    expect(check("bed-russisch-po2015", "withoutThesis", [])).toEqual(["specialisation under"]);
  });
});

describe("the Fachnote and Gesamtnote", () => {
  it("of Japanologie over four years weigh Haupt- and Nebenfach three to one (AT § 29 Abs. 2)", () => {
    const nine = { "01": 2.0, "02": 1.7, "03": 2.3, "05": 1.3, "06": 2.0, "07": 1.7, "08": 2.7, "09": 1.0 };
    const grades = graded("JP-BA-", { ...nine, 10: 2.0, 11: 1.3, 12: 3.0, 14: 1.0, 15: 2.0, 17: 1.3 });
    // (9 · 21,0 + 12 · 3,0) / 123 = 1,8292…; 0,8 · 1,8292… + 0,2 · 1,3 = 1,7234…; (3 · 1,72 + 1,65) / 4 = 1,7025.
    expect(withBwl("hf-japanologie-po2020", grades)).toEqual([1.72, 1.65, 1.7]);
  });

  it("of Sinologie count SIN-BA3-9 with 3 CP, as its other 3 are überfachlich, and weigh five to three", () => {
    const six = { 2: 1.0, 4: 1.7, 5: 2.0, 6: 2.3, 7: 2.7, 8: 1.3, 10: 2.0, 11: 1.7 };
    const grades = graded("SIN-BA3-", { ...six, 1: 1.3, 3: 2.0, 12: 1.7, 13: 2.3, 9: 4.0, 14: 1.7 });
    // (9 · 7,3 + 6 · 14,7 + 3 · 4,0) / 87 = 1,9068…; 0,8 · 1,9068… + 0,2 · 1,7 = 1,8655…; (5 · 1,86 + 3 · 1,65) / 8 = 1,78….
    expect(withBwl("hf-sinologie-po2020", grades)).toEqual([1.86, 1.65, 1.78]);
  });

  it("of Sinologie mit berufspraktischem Schwerpunkt, with and without the economics window", () => {
    const id = "hf-sinologie-berufspraktisch-po2020";
    const shared = {
      ...graded("SIN-BA3-", { 1: 1.3, 2: 1.0, 3: 2.0, 4: 1.7, 5: 2.0, 6: 2.3, 7: 2.7, 8: 1.3, 9: 4.0, 12: 1.7 }),
      ...graded("SIN-BA4-", { 2: 2.3, 3: 1.7, 8: 1.7, 9: 2.0, 10: 1.0 }),
    };
    // (9 · 12,0 + 6 · 11,0 + 12 · 1,7 + 3 · 4,0) / 114 = 1,8105…; 0,8 · 1,8105… + 0,2 · 1,0 = 1,6484….
    expect(gradeOf(id, "standard", { ...shared, "SIN-BA4-6": 1.0 })).toBe(1.64);
    // (9 · 11,0 + 6 · 11,0 + 12 · 1,7 + 3 · 4,0 + 9 · 1,3 + 9 · 2,3 + 6 · 1,7) / 129 = 240 / 129; 1,4883… + 0,2 = 1,6883….
    expect(gradeOf(id, "economics", { ...shared, B320: 1.3, B330B: 2.3, B321: 1.7 })).toBe(1.68);
  });

  it("of the Nebenfächer are the CP-weighted mean of the graded modules", () => {
    const japanese = graded("JP-BA-", { 20: 1.3, 21: 1.7, 22: 2.0, 23: 2.3, 24: 1.0, 25: 2.7, 26: 2.3, 27: 1.7 });
    // (6 · 7,3 + 9 · 7,7) / 60 = 1,885.
    expect(gradeOf("nf-japanologie-po2020", "standard", japanese)).toBe(1.88);
    const chinese = graded("SIN-BA3-", { 15: 1.3, 16: 2.0, 17: 1.7, 2: 1.0, 4: 2.3, 5: 2.0, 20: 1.7, 18: 2.7 });
    // (9 · 3,3 + 6 · 9,7 + 12 · 1,7) / 60 = 1,805.
    expect(gradeOf("nf-sinologie-po2020", "standard", chinese)).toBe(1.8);
    const shared = graded("SLA_BA_", { "02": 2.0, "03": 2.3, "05": 1.7, "06": 2.0 });
    // 11,0 / 6 = 1,8333….
    const older = graded("SLA_BA_", { "01": 1.7, "04": 1.3 });
    expect(gradeOf("nf-slavistik-po2012", "standard", { ...shared, ...older })).toBe(1.83);
    expect(gradeOf("nf-slavistik-po2026", "standard", { ...shared, "SLA26-SLA_BA_01": 1.7, SLA_BA_07_a: 1.3 })).toBe(
      1.83,
    );
  });

  it("of Slavistik as Hauptfach weigh the thesis 20 % under both POs", () => {
    const shared = graded("SLA_BA_", { "02": 2.0, "03": 2.3, "05": 1.7, "06": 2.0, "08_a": 1.0, "09_b": 2.3 });
    // 0,8 · 17,0 / 9 + 0,2 · 1,3 = 1,5111… + 0,26.
    const older = graded("SLA_BA_", { "01": 1.7, "04": 1.3, "07": 2.7, 11: 1.3 });
    expect(gradeOf("hf-slavistik-po2012", "standard", { ...shared, ...older })).toBe(1.77);
    const newer = { ...graded("SLA26-SLA_BA_", { "01": 1.7, "04": 1.3 }), SLA_BA_07_a: 2.7, SLA_BA_12: 1.3 };
    expect(gradeOf("hf-slavistik-po2026", "standard", { ...shared, ...newer })).toBe(1.77);
  });

  it("of the Masters weigh the thesis 25 % (Japanologie, Sinologie), 30 % (Koreanistik), 20 % (PGO) and 40 % (Slavistik)", () => {
    const areas = graded("JP-MA-", { 30: 1.3, 32: 1.7, 36: 2.0, 38: 2.3, 41: 1.7, 45: 1.3 });
    // 0,75 · 9,0 / 5 + 0,25 · 1,3 = 1,675, cut.
    expect(gradeOf("ma-japanologie-po2020", "standard", areas)).toBe(1.67);
    const china = graded("SIN-MA-", {
      1: 1.7,
      2: 2.0,
      3: 1.3,
      4: 2.3,
      7: 1.0,
      13: 1.7,
      5: 2.7,
      10: 2.0,
      11: 1.3,
      14: 1.0,
    });
    // (6 · 5,4 + 9 · 3,7 + 12 · 3,6 + 15 · 3,3) / 90 = 1,76; 0,75 · 1,76 + 0,25 · 1,0 = 1,57.
    expect(gradeOf("ma-sinologie-po2020", "modern", china)).toBe(1.57);
    const korea = graded("KOR-MA-", { "01": 1.7, "02": 2.0, "03": 1.3, "04": 2.3, "06": 1.0, "07": 1.7, "08": 2.0 });
    // (12 · 4,0 + 15 · 6,0) / 81 = 1,7037…; 0,7 · 1,7037… + 0,3 · 2,0 = 1,7925….
    expect(gradeOf("ma-koreanistik-po2019", "standard", korea)).toBe(1.79);
    const seoul = graded("MAKES-0", { 1: 1.7, 2: 2.0, 4: 1.3, 5: 2.3, 6: 1.0, 7: 1.7, 8: 2.0, 9: 2.0 });
    // (12 · 4,0 + 15 · 6,0 + 9 · 2,0) / 90 = 1,7333…; 1,2133… + 0,6.
    expect(gradeOf("ma-koreanistik-po2019", "makes", seoul)).toBe(1.81);
    const pgo = graded("PGO-MA-", { 1: 1.7, 2: 2.0, 3: 1.3, 6.1: 2.3, 6.2: 1.0, 7.1: 1.7, 7.8: 3.0, 8: 2.0, 12: 2.3 });
    // (12 · 10,7 + 9 · 1,3 + 6 · 3,0) / 87 = 1,8172…; 0,8 · 1,8172… + 0,2 · 2,3 = 1,9137….
    expect(gradeOf("ma-politik-und-gesellschaft-ostasiens-po2020", "standard", pgo)).toBe(1.91);
    const nine = { A02: 2.3, "06": 1.0, "03": 1.7, "04.1": 2.7, "04": 2.0 };
    const slavic = graded("SLA_MA_", { A01: 1.7, A05: 2.0, A07: 1.3, ...nine, A10: 1.3 });
    // (12 · 5,0 + 9 · 9,7) / 81 = 1,8185…; 0,6 · 1,8185… + 0,4 · 1,3 = 1,6111….
    expect(gradeOf("ma-slavistik-po2023", "literature", slavic)).toBe(1.61);
  });

  it("of the teaching subjects are cut to one decimal and leave out the thesis, in the B.Ed. Russisch also the basics", () => {
    const six = { 2: 1.3, 4: 1.7, 5: 2.7, 6: 1.7, 7: 3.0, 8: 1.0, 10: 2.0 };
    const chinese = {
      ...graded("SIN-BA3-", { 1: 1.3, 3: 2.0, 13: 2.0, ...six }),
      "SINBE-SIN-BA3-9": 2.3,
      ...graded("SIN-BE-", { 1: 1.7, 2: 4.0 }),
    };
    // (9 · 7,0 + 6 · 13,4 + 3 · 2,3) / 81 = 1,8555….
    expect(gradeOf("bed-chinesisch-po2020", "withThesis", chinese)).toBe(1.8);
    const basics = { "01": 4.0, "02": 4.0, "03": 4.0 };
    const russian = graded("RU_Be_", { ...basics, "04": 1.3, "05": 1.7, "06": 2.0, "07": 2.7, "08": 1.3, "09": 2.7 });
    // 11,7 / 6 = 1,95.
    expect(gradeOf("bed-russisch-po2015", "withoutThesis", russian)).toBe(1.9);
    // (6 · 1,7 + 9 · 2,0 + 7 · 1,3 + 6 · 3,0) / 28 = 1,975 and (11 · 1,7 + 6 · 4,3 + 5 · 2,0) / 28 = 1,946….
    expect(
      gradeOf("med-chinesisch-po2020", "withThesis", graded("SIN-ME-", { 1: 1.7, 2: 2.0, 3: 1.3, 4: 3.0, 5: 4.0 })),
    ).toBe(1.9);
    expect(gradeOf("med-russisch-po2018", "withoutThesis", graded("RU-Me-", { 1: 1.7, 3: 2.0, 5: 2.3, 6: 2.0 }))).toBe(
      1.9,
    );
  });
});

describe("the Orientierungsprüfung", () => {
  const orientation = (id: string, done: readonly string[]) =>
    ectsSummary(
      {
        catalog: bundledCatalog(id),
        calendar,
        profile: profile({ track: "standard" }),
        modules: done.map((code): ModuleState => ({ code, status: "passed", grade: 2.0 })),
        courses: [],
      },
      "2027-03-01",
    ).orientation;

  it("asks for the first two language modules, in Slavistik 2012 for the three Grundlagenmodule, by the end of FS 3", () => {
    const asked: readonly (readonly [string, readonly string[], number])[] = [
      ["hf-japanologie-po2020", codes("JP-BA-", "01", "02"), 18],
      ["nf-japanologie-po2020", ["JP-BA-20"], 6],
      ["hf-sinologie-po2020", codes("SIN-BA3-", 1, 3), 18],
      ["hf-sinologie-berufspraktisch-po2020", codes("SIN-BA3-", 1, 3), 18],
      ["nf-sinologie-po2020", codes("SIN-BA3-", 15, 16), 18],
      ["hf-slavistik-po2012", codes("SLA_BA_", "01", "02", "03"), 27],
      ["nf-slavistik-po2012", codes("SLA_BA_", "01", "02", "03"), 27],
    ];
    for (const [id, modules, ects] of asked) {
      expect(orientation(id, modules), id).toMatchObject({ required: ects, ects, met: true });
      expect(orientation(id, modules.slice(1)), id).toMatchObject({ met: false, deadline: "2028-03-31" });
    }
  });

  it("is gone in the PO of 2026, as in every Rahmenordnung of 2021", () => {
    for (const id of ["hf-slavistik-po2026", "nf-slavistik-po2026"]) expect(orientation(id, ["SLA_BA_02"])).toBeNull();
  });
});
