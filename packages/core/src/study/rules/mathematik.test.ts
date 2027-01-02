/**
 * B.Sc. and M.Sc. Mathematik and M.Sc. Mathematical Physics, the current and the previous PO each, with invented students: a
 * complete plan per Studienschwerpunkt passes, a typical mistake fails, and a small transcript gives the Gesamtnote worked out by
 * hand (two decimals, cut). What the PO leaves out of the grade (the free electives of both Mathematik degrees) is graded in each
 * transcript, so a changed rule changes the result.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import type { OwnCourse } from "./ects";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";

const planned = (codes: readonly string[], countsIn?: string): ModuleState[] =>
  codes.map((code) => ({ code, status: "planned", ...(countsIn ? { countsIn } : {}) }));
const passed = (code: string, grade: number, countsIn?: string): ModuleState => ({
  code,
  status: "passed",
  grade,
  ...(countsIn ? { countsIn } : {}),
});
const course = (block: string, ects: number): OwnCourse => ({
  id: block,
  title: `Kurs ${block}`,
  ects,
  passed: true,
  block,
});
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);
const total = (check: ReturnType<typeof planCheck>) => check.blocks.reduce((sum, b) => sum + b.ects, 0);

describe("B.Sc. Mathematik, PO 2026", () => {
  const bsc = bundledCatalog("bsc-mathematik-po2026");
  const compulsory = [
    ...["MAT-10-10", "MAT-10-12", "MAT-20-03", "MAT-20-04", "MAT-20-11", "MAT-20-12", "MAT-20-20"],
    ...["MAT-30-01", "MAT-30-02", "MAT-30-03", "MAT-30-10", "MAT-00-10", "MAT-30-20"],
  ];
  const states = planned([...compulsory, "INFM1110", "MAT-30-50", "MAT-30-51", "MAT-30-53"]);

  it("passes a complete plan with 180 CP", () => {
    const check = planCheck(bsc, states, [course("democracy", 3), course("keyOther", 15)], "standard");
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(180);
  });

  it("fails without Demokratie und sozialer Rechtsstaat, and with 18 CP in the free electives", () => {
    expect(failing(planCheck(bsc, states, [course("keyOther", 15)], "standard"))).toEqual([["democracy", "under"]]);
    const short = states.filter((s) => s.code !== "MAT-30-53");
    expect(planCheck(bsc, short, [course("democracy", 3), course("keyOther", 15)], "standard").ok).toBe(false);
  });

  it("leaves Abschnitt 4, the Informatik module included, out of the Gesamtnote (BT § 11)", () => {
    // (27 · 1,7 + 9 · 2,3 + 18 · 1,3 + 12 · 1,0) / 66 = 102 / 66 = 1,545… → 1,54
    const transcript = [
      passed("MAT-10-10", 1.7),
      passed("MAT-10-12", 2.3),
      passed("MAT-20-04", 1.3),
      passed("MAT-30-20", 1.0),
      passed("MAT-30-50", 4.0),
      passed("INFM1110", 4.0),
    ];
    expect(overallGrade(bsc, transcript, "standard").grade).toBe(1.54);
  });
});

describe("B.Sc. Mathematik, PO 2020", () => {
  const bsc = bundledCatalog("bsc-mathematik-po2020");
  const compulsory = [
    ...["MAT-10-01", "MAT-10-02", "MAT-20-01", "MAT-20-02", "MAT-20-03", "MAT-20-11", "MAT-20-12", "MAT-20-20"],
    ...["MAT-30-01", "MAT-30-02", "MAT-30-03", "MAT-30-10", "MAT-00-10", "MAT-00-20", "MAT-30-20"],
  ];
  const free = planned([...compulsory, "MAT-30-50", "MAT-30-51", "MAT-30-53"]);

  it("passes with 24 CP free electives and 18 überfachliche Kompetenzen, or 33 and 9", () => {
    const first = planCheck(bsc, free, [course("keyOther", 18)], "standard");
    expect(failing(first)).toEqual([]);
    expect(first.ok).toBe(true);
    expect(total(first)).toBe(180);
    const second = [...free, ...planned(["MAT-30-52"])];
    expect(planCheck(bsc, second, [course("keyOther", 9)], "standard").ok).toBe(true);
  });

  it("fails with the most of both, 33 and 18", () => {
    expect(planCheck(bsc, [...free, ...planned(["MAT-30-52"])], [course("keyOther", 18)], "standard").ok).toBe(false);
  });

  it("averages Abschnitt 1 to 3 and the thesis by CP (BT § 11)", () => {
    // (18 · 2,0 + 9 · 1,7 + 3 · 2,3 + 12 · 1,3) / 42 = 73,8 / 42 = 1,757… → 1,75
    const transcript = [
      passed("MAT-10-01", 2.0),
      passed("MAT-20-03", 1.7),
      passed("MAT-20-20", 2.3),
      passed("MAT-30-20", 1.3),
      passed("MAT-00-20", 4.0),
    ];
    expect(overallGrade(bsc, transcript, "standard").grade).toBe(1.75);
  });
});

it("says on the first-year modules of both B.Sc. that a missing Übungsnachweis ends the studies after FS 4, and the exception (BT § 3 Abs. 7, BRPO § 32)", () => {
  const warned = (id: "bsc-mathematik-po2026" | "bsc-mathematik-po2020") =>
    bundledCatalog(id)
      .modules.filter((m) =>
        /bis Ende des 4\. FS, sonst erlischt der Prüfungsanspruch, es sei denn, .* nicht zu vertreten/.test(
          m.assessment,
        ),
      )
      .map((m) => m.code);
  expect(warned("bsc-mathematik-po2026")).toEqual(["MAT-10-10"]);
  expect(warned("bsc-mathematik-po2020")).toEqual(["MAT-10-01", "MAT-10-02"]);
});

describe("M.Sc. Mathematik", () => {
  const current = bundledCatalog("msc-mathematik-po2026");
  const previous = bundledCatalog("msc-mathematik-po2019");
  const common = ["MAT-40-01", "MAT-40-02", "MAT-40-03"];

  it.each([
    ["algebra", ["MAT-45-01", "MAT-45-02"]],
    ["analysis", ["MAT-50-02", "MAT-50-10"]],
    ["mathPhysics", ["MAT-65-11", "MAT-65-12"]],
    ["numerics", ["MAT-70-01", "MAT-70-02"]],
    ["stochastics", ["MAT-75-01", "MAT-75-03"]],
  ])("passes a complete plan of PO 2026 with the Studienschwerpunkt %s", (track, focus) => {
    const depth = planned(["MAT-50-21", "MAT-50-29", "MAT-50-30", "MAT-50-12"], "depth");
    const states = [...planned([...common, ...focus]), ...depth];
    const check = planCheck(current, states, [course("freeOther", 30)], track);
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(120);
    expect(planCheck(current, states, [], track).ok).toBe(false);
  });

  it.each([
    ["algebra", ["MAT-45-03", "MAT-45-11"]],
    ["analysis", ["MAT-45-14", "MAT-45-24"]],
    ["mathPhysics", ["MAT-50-17", "MAT-50-18"]],
    ["numerics", ["MAT-70-02", "MAT-70-03"]],
    ["stochastics", ["MAT-75-02", "MAT-75-03"]],
  ])("passes a complete plan of PO 2019 with %s, and fails one without 12 CP Vertiefungsmodule", (track, focus) => {
    const broad = planned(["MAT-50-01", "MAT-50-02"], "depthBroad");
    const base = [...planned([...common, ...focus]), ...broad];
    const deep = planned(["MAT-50-11", "MAT-50-12"], "depthDeep");
    const check = planCheck(previous, [...base, ...deep], [course("freeOther", 30)], track);
    expect(failing(check)).toEqual([]);
    expect(check.ok).toBe(true);
    expect(total(check)).toBe(120);
    expect(failing(planCheck(previous, base, [course("freeOther", 30)], track))).toContainEqual(["depthDeep", "under"]);
  });

  it("leaves the free electives out of the Gesamtnote and cuts it after the second decimal (BT § 11; AT 2019 § 35 Abs. 2)", () => {
    // (9 · 1,3 + 3 · 2,0 + 9 · 2,0 + 30 · 1,0) / 51 = 65,7 / 51 = 1,288… → 1,28
    const transcript = [
      passed("MAT-45-03", 1.3),
      passed("MAT-40-01", 2.0),
      passed("MAT-50-11", 2.0, "depthDeep"),
      passed("MAT-40-03", 1.0),
      passed("MAT-70-02", 4.0, "free"),
    ];
    expect(overallGrade(previous, transcript, "algebra").grade).toBe(1.28);
  });
});

describe("M.Sc. Mathematical Physics", () => {
  const codes = [
    ...["MAT-65-11", "MAT-65-12", "MAT-65-13", "MAT-40-31", "MAT-40-32", "MAT-40-33"],
    ...["MAT-65-14", "MAT-65-15", "MAT-65-21", "MAT-45-20", "MAT-40-41", "MAT-40-42", "MAT-40-43"],
  ];

  it.each(["msc-mathematical-physics-po2026", "msc-mathematical-physics-po2019"] as const)(
    "%s passes a complete plan with 120 CP, and fails one with 27 CP free electives",
    (id) => {
      const catalog = bundledCatalog(id);
      const check = planCheck(catalog, planned(codes), [], "standard");
      expect(failing(check)).toEqual([]);
      expect(check.ok).toBe(true);
      expect(total(check)).toBe(120);
      const short = codes.filter((code) => code !== "MAT-45-20");
      expect(planCheck(catalog, planned(short), [], "standard").ok).toBe(false);
    },
  );

  it("weighs the Abschlussmodul 33 % and the mean of the other graded modules 67 %, the free electives included (BT § 11)", () => {
    // (9 · 2,0 + 3 · 1,0 + 9 · 1,7) / 21 = 36,3 / 21 = 1,7285…; 0,33 · 1,3 + 0,67 · 1,7285… = 1,587… → 1,58
    const transcript = [
      passed("MAT-65-11", 2.0),
      passed("MAT-40-33", 1.0),
      passed("MAT-65-14", 1.7),
      passed("MAT-40-43", 1.3),
    ];
    for (const id of ["msc-mathematical-physics-po2026", "msc-mathematical-physics-po2019"] as const)
      expect(overallGrade(bundledCatalog(id), transcript, "standard").grade, id).toBe(1.58);
  });
});
