/**
 * The plans of the Katholisch-Theologische Fakultät by the study start: its B.A., Magister, Theologische Hauptprüfung and Lehramt
 * share courses that run every second year, so they must say the same of the same semester (`planForStart.test.ts` has the Lehramt's
 * plan in full). Semesters by hand from the handbooks of 24.06.2026: Hauptfach p. 10, Nebenfach p. 9, Magister p. 11 to 13.
 */
import { describe, expect, it } from "vitest";
import { catalogIssues } from "../rules/check";
import type { ProgrammeCatalog } from "../rules/types";
import { parseSemesterName, type SemesterName } from "../semester/semesterName";
import { nthSemesterName } from "../semester/studySemesters";
import { catalogOf } from "./degree";
import { planForStart } from "./planForStart";
import { bundledCatalog, type ProgrammeId } from "./registry";

const MAGISTER = "magister-theologiae-po2015";
const CHURCH = "theologische-hauptpruefung-po2015";
const HF = "hf-katholische-theologie-po2015";
const NF = "nf-katholische-theologie-po2015";
const BED = "bed-katholische-theologie-po2015";
const ALL = [MAGISTER, CHURCH, HF, NF, BED] as const;

const of = (id: ProgrammeId, studyStart: SemesterName | null, leaveSemesters: readonly SemesterName[] = []) =>
  planForStart(bundledCatalog(id), { studyStart, leaveSemesters });
const planOf = (catalog: ProgrammeCatalog) => Object.values(catalog.rules)[0]?.modelPlan ?? [];
/** "MGP 5 14" of a semester; an open block "foundation 14 offen". */
const semester = (catalog: ProgrammeCatalog, n: number) =>
  planOf(catalog)
    .filter((e) => e.studySemester === n)
    .map((e) => (e.kind === "module" ? `${e.code} ${e.ects}` : `${e.blocks.join()} ${e.ects} offen`))
    .sort();
const recommended = (catalog: ProgrammeCatalog, code: string) =>
  catalog.modules.find((m) => m.code === code)?.recommendedSemester;

/** Starts of both terms and years, and leave before, between and after the modules of every second year. */
const STARTS: readonly SemesterName[] = ["WS 2024/25", "WS 2025/26", "SS 2025", "SS 2026"];
const leaves = (start: SemesterName): readonly (readonly SemesterName[])[] => {
  const nth = (n: number) => nthSemesterName(start, [], n);
  const single = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => [nth(n)]);
  const year = [2, 3, 4, 5, 6, 7, 8].map((n) => [nth(n), nth(n + 1)]);
  const apart = [
    [2, 5],
    [3, 6],
    [3, 8],
    [4, 7],
    [6, 9],
  ].map((pair) => pair.map(nth));
  return [[], ...single, ...year, ...apart];
};
const CASES = STARTS.flatMap((start) => leaves(start).map((leave) => ({ start, leave })));

describe("The Magister's two printed plans", () => {
  it("are the whole plan after a start in an even and in an odd year", () => {
    const plans = (start: SemesterName) =>
      [3, 4, 5, 6, 7, 8, 9].map((n) => semester(of(MAGISTER, start), n).join(" | "));
    expect(plans("WS 2026/27")).toEqual([
      "MGP 2 15 | MGP 3 13 | MGP 9 6",
      "MGP 1 12 | MGP 4 13 | MGP 9 6",
      "MGP 5 14 | MGP 6 13",
      "MGP 7 15 | MGP 8 13",
      "MVP 3 15 | MVP 4 3 | MVP 6 12",
      "MVP 4 10 | MVP 5 12 | MVP 7 9",
      "MVP 1 11 | MVP 2 12 | MVP 9 6",
    ]);
    expect(plans("WS 2027/28")).toEqual([
      "MGP 5 14 | MGP 6 13",
      "MGP 7 15 | MGP 8 13",
      "MGP 2 15 | MGP 3 13 | MGP 9 6",
      "MGP 1 12 | MGP 4 13 | MGP 9 6",
      "MVP 1 11 | MVP 2 12 | MVP 4 2 | MVP 5 2",
      "MVP 4 11 | MVP 5 10 | MVP 7 9",
      "MVP 3 15 | MVP 6 12 | MVP 9 6",
    ]);
  });

  it("move the modules that run every year with those that don't", () => {
    for (const code of ["MGP 2", "MGP 9"])
      expect([recommended(of(MAGISTER, "WS 2026/27"), code), recommended(of(MAGISTER, "WS 2027/28"), code)]).toEqual([
        3, 5,
      ]);
    expect([
      recommended(of(MAGISTER, "WS 2026/27"), "MVP 5"),
      recommended(of(MAGISTER, "WS 2027/28"), "MVP 5"),
    ]).toEqual([8, 7]);
  });

  it("name no module of every second year before a start is known, after one in summer, or in a shifted term", () => {
    for (const catalog of [bundledCatalog(MAGISTER), of(MAGISTER, null), of(MAGISTER, "SS 2026")]) {
      expect(semester(catalog, 3)).toEqual(["MGP 9 6", "foundation 13 offen", "foundation 15 offen"]);
      expect(recommended(catalog, "MGP 5")).toBe(0);
    }
    // Leave in the fifth semester: what came before stays, the rest has no semester.
    const late = of(MAGISTER, "WS 2024/25", ["WS 2026/27"]);
    expect(semester(late, 4)).toEqual(["MGP 1 12", "MGP 4 13", "MGP 9 6"]);
    expect(semester(late, 5)).toEqual(["foundation 13 offen", "foundation 14 offen"]);
  });

  it("change over at the Vertiefungsphase after a year's leave before it", () => {
    const even = of(MAGISTER, "WS 2024/25", ["WS 2027/28", "SS 2028"]);
    expect(semester(even, 5)).toEqual(["MGP 5 14", "MGP 6 13"]);
    expect(semester(even, 7)).toEqual(["MVP 1 11", "MVP 2 12", "MVP 4 2", "MVP 5 2"]);
    expect([recommended(even, "MVP 1"), recommended(even, "MVP 3"), recommended(even, "MVP 5")]).toEqual([7, 9, 7]);
  });
});

describe("Every plan of the faculty, for each start and leave", () => {
  it("names a module of every second year only in a term and year it runs in", () => {
    for (const id of ALL)
      for (const { start, leave } of CASES) {
        const catalog = of(id, start, leave);
        for (const module of catalog.modules) {
          if (!module.everySecondYear) continue;
          const named = planOf(catalog).flatMap((e) =>
            e.kind === "module" && e.code === module.code ? [e.studySemester] : [],
          );
          for (const n of [...named, ...(module.recommendedSemester ? [module.recommendedSemester] : [])]) {
            const at = parseSemesterName(nthSemesterName(start, leave, n));
            const where = `${id} ${module.code} ${start} ${leave.join()} ${n}`;
            expect(at?.year !== undefined && (at.year % 2 ? "odd" : "even"), where).toBe(module.everySecondYear.years);
            expect(module.offered, where).toContain(at?.term);
          }
        }
      }
  });

  it("holds the whole degree's ECTS, each module once and no more than it has", () => {
    for (const id of ALL)
      for (const { start, leave } of CASES) {
        const catalog = of(id, start, leave);
        const where = `${id} ${start} ${leave.join()}`;
        const plan = planOf(catalog);
        expect(
          plan.reduce((sum, e) => sum + e.ects, 0),
          where,
        ).toBe(Object.values(catalog.rules)[0]?.totalEcts);
        for (const { code, ects } of catalog.modules) {
          const held = plan.reduce((sum, e) => sum + (e.kind === "module" && e.code === code ? e.ects : 0), 0);
          expect([0, ects], `${where} ${code}`).toContain(held);
        }
      }
  });

  it("puts the courses the Lehramt, the Hauptfach and the Nebenfach share into the same semester", () => {
    for (const { start, leave } of CASES) {
      const own = (id: ProgrammeId, prefix: string) => {
        const catalog = of(id, start, leave);
        return [1, 2, 3, 4].map((n) => recommended(catalog, `${prefix} ${n}`));
      };
      const lehramt = own(BED, "LHS");
      expect(own(HF, "BAHS"), `${start} ${leave.join()}`).toEqual(lehramt);
      expect(own(NF, "NFHS"), `${start} ${leave.join()}`).toEqual(lehramt);
    }
  });

  it("follows the start in a degree made of parts, whichever part has it", () => {
    for (const [programme, parts, code] of [
      [HF, [HF, "nf-islamische-theologie-po2023"], "BAHS 1"],
      ["hf-religionswissenschaft-po2023", ["hf-religionswissenschaft-po2023", NF], "NFHS 1"],
    ] as const) {
      const catalog = catalogOf({ programme, parts });
      const at = (studyStart: SemesterName) => planForStart(catalog, { studyStart, leaveSemesters: [] });
      const named = (own: ProgrammeCatalog) =>
        planOf(own).flatMap((e) => (e.kind === "module" && e.code === code ? [e.studySemester] : []));
      expect([named(at("WS 2026/27")), named(at("WS 2027/28")), named(at("SS 2027"))]).toEqual([[3], [5], []]);
    }
  });
});

describe("catalogIssues on modules of every second year", () => {
  const magister = bundledCatalog(MAGISTER);
  const issues = (change: (catalog: ProgrammeCatalog) => void) => {
    const broken = JSON.parse(JSON.stringify(magister)) as ProgrammeCatalog;
    change(broken);
    return catalogIssues(broken).join("\n");
  };
  type Loose = {
    modules: { code: string; recommendedSemester: number; everySecondYear?: { semesters: number[]; years: string } }[];
  };
  const module = (catalog: ProgrammeCatalog, code: string) =>
    (catalog as unknown as Loose).modules.find((m) => m.code === code) as Loose["modules"][number];

  it("asks for one semester after each start, and none without one", () => {
    expect(issues(() => {})).toBe("");
    expect(issues((c) => (module(c, "MGP 5").everySecondYear = { semesters: [3, 7], years: "even" }))).toContain(
      "MGP 5: every second",
    );
    expect(issues((c) => (module(c, "MGP 5").recommendedSemester = 3))).toContain("MGP 5: every second");
  });

  it("finds a module in the printed plan of the wrong year", () => {
    expect(issues((c) => (module(c, "MGP 5").everySecondYear = { semesters: [3, 5], years: "odd" }))).toContain(
      "MGP 5 doesn't run in semester 5 of the even years' plan",
    );
  });
});
