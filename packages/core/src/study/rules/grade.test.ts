/** The Gesamtnote and the Zielnote outlook on EcoBA: 66 % Schwerpunkte and thesis, 34 % the rest (§ 13 BT). */
import { describe, expect, it } from "vitest";
import { forTrack } from "../catalog/lookup";
import type { ModuleStatus } from "../plan/status";
import { catalog, state } from "../testFixtures";
import { gradeGroups, overallGrade } from "./grade";
import { targetOutlook } from "./targetOutlook";
import type { ProgrammeCatalog, TrackId } from "./types";

const BASICS = ["B110", "B130", "B180", "B200", "E101", "E130", "E170", "S100", "S110", "S111"];
const passed = (codes: readonly string[], grade: number, status: ModuleStatus = "passed") =>
  codes.map((code) => state(code, { status, grade }));

describe("overall grade (§ 13 BT)", () => {
  it("weights the 66 % and 34 % groups by ECTS and cuts the result after two decimals", () => {
    const result = overallGrade(
      catalog,
      [
        state("B110", { status: "passed", grade: 1.7 }),
        state("B130", { status: "passed", grade: 2.3 }),
        state("E330", { status: "passed", grade: 1.3 }),
        // B220 is Elective Studies in the Economics track, so it joins the 66 % group
        state("B220", { status: "passed", grade: 2.0 }),
        state("SQ100", { status: "passed" }),
      ],
      "economics",
    );
    const [focus, other] = result.groups;
    expect(other).toEqual({ weight: 0.34, ects: 12, mean: 2 });
    expect(focus?.ects).toBe(15);
    expect(focus?.mean).toBeCloseTo(1.58, 10);
    expect(result).toMatchObject({ grade: 1.72, invalid: [], missing: [] });
  });

  it("counts B220 in the 34 % group where it is compulsory or a profile module, in the 66 % one as Elective Studies", () => {
    const result = overallGrade(catalog, [state("B220", { status: "passed", grade: 2.0 })], "ba");
    expect(result.grade).toBe(2);
    expect(result.groups.map((g) => g.mean)).toEqual([null, 2]);
    const chosen = overallGrade(
      catalog,
      [state("B220", { status: "passed", grade: 2.0, countsIn: "electiveStudies" })],
      "none",
    );
    expect(chosen.groups.map((g) => g.mean)).toEqual([2, null]);
  });

  it("treats a pass without grade as valid and lists only graded modules still missing one (bug #19)", () => {
    const result = overallGrade(
      catalog,
      [
        state("DS321", { status: "passed" }),
        state("E313", { status: "passed" }),
        state("B180", { status: "recognised" }),
        state("S110", { status: "passed", grade: 1.1 }),
        state("S111", { status: "passed", grade: 5.0 }),
        state("B200", { status: "recognised", grade: 1.8 }),
      ],
      "economics",
    );
    expect(result).toMatchObject({ grade: 1.8, invalid: ["S110", "S111"], missing: ["E313"] });
    expect(result.groups.map((g) => g.mean)).toEqual([null, 1.8]);
  });

  it("has no grade before the first one", () => {
    expect(overallGrade(catalog, [], "open").grade).toBeNull();
  });

  it("cuts the Gesamtnote after two decimals, but not the group means (BT § 13, BRPO § 35 (2))", () => {
    const states = [
      state("E330", { status: "passed", grade: 1.0 }),
      state("E313", { status: "passed", grade: 1.0 }),
      state("B110", { status: "passed", grade: 1.0 }),
      state("B130", { status: "passed", grade: 2.3 }),
      state("E101", { status: "passed", grade: 2.0 }),
    ];
    const result = overallGrade(catalog, states, "economics");
    // 0.66 · 1.0 + 0.34 · 1.7666… = 1.2606… → 1.26; with the group mean cut to 1.76 first it would be 1.25.
    expect(result.grade).toBe(1.26);
    expect(result.groups[1]?.mean).toBeCloseTo(53 / 30, 10);
  });
});

describe("cutting, never rounding (BRPO 2021 § 19 Abs. 3 Satz 3, for the Gesamtnote with § 35 Abs. 2; Philip, 12.11.)", () => {
  // "Dabei werden zwei Dezimalstellen hinter dem Komma berücksichtigt; alle weiteren Stellen werden ohne Rundung gestrichen."
  // The earlier tests' figures (1,7228, 1,2606, 1,831) read the same rounded; these don't.
  it("cuts a Gesamtnote of 1,7666… to 1,76, where rounding would give 1,77", () => {
    const states = [
      state("B110", { status: "passed", grade: 1.0 }),
      state("B130", { status: "passed", grade: 2.3 }),
      state("E101", { status: "passed", grade: 2.0 }),
    ];
    expect(overallGrade(catalog, states, "economics").grade).toBe(1.76);
  });

  it("cuts the mean a Zielnote of 2,1 needs, 1,9553…, to 1,95, where rounding would give 1,96", () => {
    // (2,1 − 0,34 · 48 · 2,7 / 84) / (0,34 · 36 / 84 + 0,66) = 1,9553…
    expect(targetOutlook(catalog, passed(BASICS.slice(0, 8), 2.7), "economics", 2.1)).toEqual({
      kind: "needs",
      average: 1.95,
    });
  });
});

describe("Zielnote outlook (§ 13 BT)", () => {
  it("needs a Zielnote and a first grade", () => {
    expect(targetOutlook(catalog, passed(BASICS, 2.0), "economics", undefined)).toEqual({ kind: "none" });
    expect(targetOutlook(catalog, [], "economics", 2.0)).toEqual({ kind: "none" });
  });

  it("weighs each group with its blocks' ECTS: 87 and 84 in Economics, 75 and 96 in Business Administration", () => {
    const totals = (track: TrackId) => gradeGroups(catalog, [], track).map((group) => group.total);
    expect(totals("economics")).toEqual([87, 84]);
    expect(totals("ba")).toEqual([75, 96]);
    expect(totals("none")).toEqual([75, 96]);
  });

  it("names each group's blocks, mean and graded ECTS, and drops ECTS that never get a grade from its total", () => {
    const groups = gradeGroups(
      catalog,
      [...passed(["B110", "B130"], 2.0), state("E381", { status: "passed" })],
      "economics",
    );
    expect(groups.map(({ blocks, weight, ects, total, mean }) => ({ blocks, weight, ects, total, mean }))).toEqual([
      { blocks: ["focus", "thesis"], weight: 0.66, ects: 0, total: 81, mean: null },
      { blocks: ["compulsory"], weight: 0.34, ects: 12, total: 84, mean: 2 },
    ]);
  });

  it("names the mean the open ECTS need, cut after two decimals", () => {
    // 48 of 84 ECTS at 2,7: (2,0 − 0,34 · 48 · 2,7 / 84) / (0,34 · 36 / 84 + 0,66) = 1,831…
    expect(targetOutlook(catalog, passed(BASICS.slice(0, 8), 2.7), "economics", 2.0)).toEqual({
      kind: "needs",
      average: 1.83,
    });
  });

  it("says when the target is safe with pass grades, or out of reach even with 1,0", () => {
    expect(targetOutlook(catalog, passed(BASICS, 1.0), "economics", 3.5)).toEqual({ kind: "safe" });
    expect(targetOutlook(catalog, passed(BASICS, 4.0), "economics", 1.0)).toEqual({ kind: "unreachable" });
  });

  it("leaves modules that never carry a grade out of the weighting", () => {
    const base = [...passed(BASICS.slice(0, 8), 2.7), state("BA302", { status: "passed", grade: 1.0 })];
    expect(targetOutlook(catalog, base, "economics", 2.0)).toEqual({ kind: "needs", average: 1.93 });
    // DS321 is ungraded: the 66 % group weighs 81 ECTS instead of 87.
    expect(targetOutlook(catalog, [...base, state("DS321", { status: "passed" })], "economics", 2.0)).toEqual({
      kind: "needs",
      average: 1.94,
    });
    // Recognised as "bestanden" (BRPO § 38 (4)): the 34 % group weighs 78 ECTS.
    const recognised = targetOutlook(catalog, [...base, state("B240", { status: "recognised" })], "economics", 2.0);
    expect(recognised).not.toEqual(targetOutlook(catalog, base, "economics", 2.0));
  });

  it("asks the target of the groups that carry grades when another group ends with no graded ECTS", () => {
    const economics = forTrack(catalog.rules, "economics");
    const sizes: Readonly<Record<string, number>> = { focus: 0, thesis: 0 };
    const compulsoryOnly: ProgrammeCatalog = {
      ...catalog,
      rules: {
        ...catalog.rules,
        economics: {
          ...economics,
          blocks: economics.blocks.map((b) => (b.id in sizes ? { ...b, ects: { min: 0, max: 0 } } : b)),
        },
      },
    };
    // Only the 34 % group is left, so the Gesamtnote is its mean: 2,0 so far needs 2,0 from the rest, not "safe".
    expect(targetOutlook(compulsoryOnly, passed(["B110", "B130"], 2.0), "economics", 2.0)).toEqual({
      kind: "needs",
      average: 2,
    });
  });

  it("counts an own block's graded courses up to its maximum, ungraded ones out of the group's total, nothing without ECTS", () => {
    const economics = forTrack(catalog.rules, "economics");
    const own = economics.blocks.find((b) => b.pool.kind === "own")?.id ?? "";
    const graded: ProgrammeCatalog = {
      ...catalog,
      rules: {
        ...catalog.rules,
        economics: {
          ...economics,
          grade: { groups: economics.grade.groups.map((g, i) => (i === 1 ? { ...g, blocks: [...g.blocks, own] } : g)) },
        },
      },
    };
    const courses = [
      { id: "x", title: "Fehleintrag", ects: -3, passed: true, grade: 1.0 },
      { id: "a", title: "Spanisch A1", ects: 6, passed: true, grade: 1.0 },
      { id: "b", title: "Rhetorik", ects: 6, passed: true, grade: 4.0 },
    ];
    // 9 ECTS count: 6 at 1,0 and 3 of the second at 4,0.
    expect(overallGrade(graded, [], "economics", courses).groups[1]).toEqual({ weight: 0.34, ects: 9, mean: 2 });
    const before = gradeGroups(graded, [], "economics")[1]?.total ?? 0;
    const ungraded =
      gradeGroups(graded, [], "economics", [{ id: "c", title: "Praktikum", ects: 6, passed: true }])[1]?.total ?? 0;
    expect(before - ungraded).toBe(6);
  });

  it("compares the Gesamtnote with the target once nothing is left to grade", () => {
    const economics = forTrack(catalog.rules, "economics");
    const sizes: Readonly<Record<string, number>> = { compulsory: 12, focus: 0, thesis: 0 };
    const small: ProgrammeCatalog = {
      ...catalog,
      rules: {
        ...catalog.rules,
        economics: {
          ...economics,
          blocks: economics.blocks.map((b) =>
            b.id in sizes ? { ...b, ects: { min: sizes[b.id] ?? 0, max: sizes[b.id] ?? 0 } } : b,
          ),
        },
      },
    };
    const states = [state("B110", { status: "passed", grade: 1.7 }), state("B130", { status: "passed", grade: 2.3 })];
    expect(targetOutlook(small, states, "economics", 2.0)).toEqual({ kind: "done", reached: true });
    expect(targetOutlook(small, states, "economics", 1.9)).toEqual({ kind: "done", reached: false });
  });
});
