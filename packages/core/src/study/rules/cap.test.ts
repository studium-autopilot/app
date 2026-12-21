/**
 * More passed in a Wahlpflicht block than it takes: the ECTS count up to the block's (and a sum's) maximum, and the grade weighs
 * the block with no more than that, each module with the same share until the student marks the rest as Zusatzleistung.
 */
import { describe, expect, it } from "vitest";
import bscBiologie from "../../../data/catalogs/bsc-biologie-po2024.json";
import mscEconomics from "../../../data/catalogs/msc-economics-po2023.json";
import mscQds from "../../../data/catalogs/msc-quantitative-data-science-methods-po2023.json";
import { forTrack } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { catalog, profile, state, studyData } from "../testFixtures";
import { countedEcts } from "./cap";
import { ectsSummary } from "./ects";
import { overallGrade } from "./grade";
import type { Block, ProgrammeCatalog, TrackRules } from "./types";

const today = "2026-10-18";
const passed = (code: string, grade?: number, extra: Partial<ModuleState> = {}) =>
  state(code, { status: "passed", ...(grade !== undefined ? { grade } : {}), ...extra });
const block = (
  id: string,
  codes: string[],
  min: number,
  max: number,
  kind: "modules" | "choose" = "choose",
): Block => ({ id, name: id, ects: { min, max }, pool: { kind, codes } });

/** An invented single-track programme on EcoBA's modules (6 ECTS each): B110 compulsory, a Wahlpflicht block, and optionally a sum. */
function invented(blocks: Block[], sums: TrackRules["sums"] = [], totalEcts = 12): ProgrammeCatalog {
  const { orientation: _o, thesis: _t, ...base } = forTrack(catalog.rules, "economics");
  const { trackChoiceStudySemester: _tc, ...catalogBase } = catalog;
  const rules: TrackRules = {
    ...base,
    totalEcts,
    blocks,
    sums,
    modelPlan: [],
    grade: { groups: [{ blocks: blocks.map((b) => b.id), weight: 1 }] },
  };
  return {
    ...catalogBase,
    tracks: [{ id: "standard", name: "Standard" }],
    undecidedTrack: "standard",
    rules: { standard: rules },
  };
}
const summary = (c: ProgrammeCatalog, modules: ModuleState[], track = "standard") =>
  ectsSummary(studyData({ catalog: c, modules, profile: profile({ track }) }), today);

describe("countedEcts", () => {
  const rules = (sums: TrackRules["sums"]) => ({
    ...forTrack(catalog.rules, "economics"),
    blocks: [block("a", [], 0, 12), block("b", [], 0, 12), block("c", [], 0, 12)],
    sums,
  });

  it("caps a block at its maximum and gives each of its modules the same share", () => {
    const result = countedEcts(
      rules([]),
      new Map([
        ["a", 18],
        ["b", 6],
      ]),
    );
    expect(result.blocks.get("a")).toEqual({ done: 18, capped: 12, counted: 12, share: 12 / 18 });
    expect(result.blocks.get("b")).toEqual({ done: 6, capped: 6, counted: 6, share: 1 });
    expect(result.blocks.get("c")).toEqual({ done: 0, capped: 0, counted: 0, share: 1 });
  });

  it("keeps a sum's maximum across its blocks, a nested sum first", () => {
    const sums = [
      { blocks: ["a", "b", "c"], min: 0, max: 18 },
      { blocks: ["a", "b"], min: 0, max: 12 },
    ];
    const result = countedEcts(
      rules(sums),
      new Map([
        ["a", 12],
        ["b", 12],
        ["c", 12],
      ]),
    );
    // a + b: 24 → 12 (6 each); then a + b + c: 24 → 18 (4.5, 4.5, 9).
    expect([...result.blocks.values()].map((b) => b.counted)).toEqual([4.5, 4.5, 9]);
    expect(result.sums).toEqual([
      { blocks: ["a", "b", "c"], done: 24, max: 18 },
      { blocks: ["a", "b"], done: 24, max: 12 },
    ]);
  });

  it("does not report an outer sum as overflowing once its nested sum is capped", () => {
    const sums = [
      { blocks: ["a", "b", "c"], min: 0, max: 18 },
      { blocks: ["a", "b"], min: 0, max: 12 },
    ];
    const result = countedEcts(
      rules(sums),
      new Map([
        ["a", 12],
        ["b", 12],
        ["c", 6],
      ]),
    );
    expect([...result.blocks.values()].map((b) => b.counted)).toEqual([6, 6, 6]);
    expect(result.sums).toEqual([
      { blocks: ["a", "b", "c"], done: 18, max: 18 },
      { blocks: ["a", "b"], done: 24, max: 12 },
    ]);
  });

  it("respects block floors and nested sum minimums when scaling an overflowing outer sum", () => {
    const nested = {
      ...forTrack(catalog.rules, "economics"),
      blocks: [block("a", [], 0, 20), block("b", [], 0, 20), block("c", [], 0, 20)],
      sums: [
        { blocks: ["a", "b"], min: 24, max: 30 },
        { blocks: ["a", "b", "c"], min: 30, max: 30 },
      ],
    };
    const result = countedEcts(
      nested,
      new Map([
        ["a", 15],
        ["b", 15],
        ["c", 15],
      ]),
    );
    // a + b stops at its inner min 24 (12 each), and c absorbs the rest down to 6.
    expect(result.blocks.get("a")?.counted).toBeCloseTo(12, 10);
    expect(result.blocks.get("b")?.counted).toBeCloseTo(12, 10);
    expect(result.blocks.get("c")?.counted).toBeCloseTo(6, 10);
  });

  it("falls back to proportional scaling when block floors conflict with sum.max", () => {
    const conflicting = {
      ...forTrack(catalog.rules, "economics"),
      blocks: [block("a", [], 6, 12), block("b", [], 6, 12)],
      sums: [{ blocks: ["a", "b"], min: 0, max: 9 }],
    };
    const result = countedEcts(
      conflicting,
      new Map([
        ["a", 12],
        ["b", 12],
      ]),
    );
    expect(result.blocks.get("a")?.counted).toBeCloseTo(4.5, 10);
    expect(result.blocks.get("b")?.counted).toBeCloseTo(4.5, 10);
  });
});

describe("ECTS past a block's maximum (invented programme)", () => {
  const c = invented([
    block("compulsory", ["B110"], 6, 6, "modules"),
    block("elective", ["B290", "E210", "S220"], 6, 6),
  ]);

  it("counts the block up to its maximum, so surplus never completes the degree", () => {
    const result = summary(c, [passed("B290"), passed("E210")]);
    expect(result.blocks.find((b) => b.block === "elective")).toEqual({
      block: "elective",
      earned: 6,
      done: 12,
      min: 6,
      max: 6,
    });
    expect(result).toMatchObject({ earned: 6, total: 12, complete: false });
    expect(summary(c, [passed("B110"), passed("B290"), passed("E210")])).toMatchObject({ earned: 12, complete: true });
  });

  it("counts a module the student marks as Zusatzleistung outside the block, so the rest counts in full", () => {
    const result = summary(c, [passed("B110"), passed("B290"), passed("E210", undefined, { additional: true })]);
    expect(result.blocks.find((b) => b.block === "elective")).toMatchObject({ earned: 6, done: 6 });
    expect(result).toMatchObject({ earned: 12, additional: 6, complete: true });
  });

  it("isn't complete while a block is under its minimum, even with the total reached", () => {
    const wide = invented(
      [block("compulsory", ["B110"], 6, 6, "modules"), block("x", ["B290", "E210"], 0, 12), block("y", ["S220"], 6, 6)],
      [],
      18,
    );
    expect(summary(wide, [passed("B110"), passed("B290"), passed("E210")])).toMatchObject({
      earned: 18,
      complete: false,
    });
  });

  it("keeps a sum across blocks at its maximum and reports it", () => {
    const sums = [{ blocks: ["x", "y"], min: 12, max: 12 }];
    const summed = invented(
      [
        block("compulsory", ["B110"], 6, 6, "modules"),
        block("x", ["B290", "E210"], 0, 12),
        block("y", ["S220", "B240"], 0, 12),
      ],
      sums,
      18,
    );
    const result = summary(summed, [passed("B110"), passed("B290"), passed("E210"), passed("S220"), passed("B240")]);
    expect(result).toMatchObject({ earned: 18, complete: true, sumsOver: [{ blocks: ["x", "y"], done: 24, max: 12 }] });
    expect(summary(summed, [passed("B110"), passed("B290"), passed("E210")])).toMatchObject({
      earned: 18,
      complete: true,
      sumsOver: [],
    });
  });

  it("weighs the block in the grade with what counts, each module with the same share", () => {
    const states = [passed("B110", 1.0), passed("B290", 2.0), passed("E210", 4.0)];
    // B110 6 × 1.0, the block's 12 ECTS at a share of ½: 3 × 2.0 + 3 × 4.0 → (6 + 6 + 12) / 12.
    expect(overallGrade(c, states, "standard")).toMatchObject({ grade: 2, groups: [{ ects: 12, mean: 2 }] });
    expect(overallGrade(c, [...states.slice(0, 2), passed("E210", 4.0, { additional: true })], "standard").grade).toBe(
      1.5,
    );
  });
});

describe("ECTS past a block's maximum on bundled catalogs", () => {
  it("EcoBA (BA track): three profile modules count 12 of 18 ECTS, and the Profilbildungsbereich weighs 12 in the 34 % group", () => {
    const states = [passed("B110", 1.0), passed("B290", 2.0), passed("E210", 2.0), passed("S220", 2.0)];
    const result = summary(catalog, states, "ba");
    expect(result.blocks.find((b) => b.block === "profile")).toMatchObject({ earned: 12, done: 18 });
    expect(result.earned).toBe(18);
    const other = overallGrade(catalog, states, "ba").groups[1];
    // (6 × 1.0 + 12 × 2.0) / 18; uncapped it was (6 + 36) / 24 = 1.75.
    expect(other?.ects).toBe(18);
    expect(other?.mean).toBeCloseTo(30 / 18, 10);
  });

  it("B.Sc. Biologie: 42 ECTS of Schwerpunktmodule weigh 30 in the factor grade", () => {
    const bio = bscBiologie as unknown as ProgrammeCatalog;
    const focus = ["Bio-FBB02", "Bio-FBB03", "Bio-EVE02", "Bio-EVE03", "Bio-EVE04"].map((code) => passed(code, 1.0));
    const states = [...focus, passed("Bio-EVE01", 4.0), passed("Bio-BCH", 2.0)];
    const result = overallGrade(bio, states, "standard");
    // Factor 1 on the 30 counted focus ECTS (mean (30 + 48) / 42), factor ½ on Bio-BCH's 9.
    const mean = 78 / 42;
    expect(result.groups[0]?.ects).toBeCloseTo(30, 10);
    expect(result.grade).toBe(Math.trunc(((30 * mean + 4.5 * 2) / 34.5) * 100) / 100);
    expect(
      ectsSummary(
        studyData({ catalog: bio, modules: states, profile: profile({ track: "standard" }) }),
        today,
      ).blocks.find((b) => b.block === "focusModules"),
    ).toMatchObject({
      earned: 30,
      done: 42,
    });
  });

  it("M.Sc. Economics (economicHistory): passing extra electives keeps trackCompulsory + trackElective at their 21 CP floor", () => {
    const eco = mscEconomics as unknown as ProgrammeCatalog;
    const eh = forTrack(eco.rules, "economicHistory");
    const done = new Map<string, number>([
      ["coreMicro", 9],
      ["coreMacro", 9],
      ["coreEconometrics", 9],
      ["trackCompulsory", 18],
      ["trackElective", 3],
      ["specialization", 39],
      ["elective", 9],
      ["advancedTopics", 9],
      ["thesis", 24],
    ]);
    const kept = countedEcts(eh, done);
    expect(kept.blocks.get("trackCompulsory")?.counted).toBeCloseTo(18, 10);
    expect(kept.blocks.get("trackElective")?.counted).toBeCloseTo(3, 10);
    expect(
      (kept.blocks.get("trackCompulsory")?.counted ?? 0) + (kept.blocks.get("trackElective")?.counted ?? 0),
    ).toBeCloseTo(21, 10);
    expect(kept.blocks.get("specialization")?.counted).toBeCloseTo(33, 10);
    expect(kept.blocks.get("elective")?.counted).toBeCloseTo(6, 10);
    // And via ectsSummary, passing extra electives never flips complete to false.
    const states = [
      "E424",
      "E433",
      "S422",
      "CM5_02",
      "MA5_02",
      "E480",
      "E580",
      "E481",
      "S414",
      "E422",
      "E431",
      "E432",
      "E434",
      "E435",
      "E410",
      "DS401",
    ].map((code) => passed(code, 2.0));
    const ehStates = states.map((s) =>
      ["E422", "E431", "E432", "E434", "E435", "E410"].includes(s.code)
        ? { ...s, countsIn: "specialization" }
        : s.code === "DS401"
          ? { ...s, countsIn: "elective" }
          : s,
    );
    const result = summary(eco, ehStates, "economicHistory");
    expect(result.earned).toBe(120);
    expect(result.complete).toBe(true);
  });

  it("M.Sc. Quantitative Data Science Methods: overflowing the 90-CP sum never shrinks compulsory foundationsCompulsory (15 CP)", () => {
    const qds = mscQds as unknown as ProgrammeCatalog;
    const std = forTrack(qds.rules, "standard");
    const kept = countedEcts(
      std,
      new Map([
        ["foundationsCompulsory", 15],
        ["foundations", 12],
        ["psychometrics", 30],
        ["econometrics", 24],
        ["machineLearning", 18],
        ["thesis", 30],
      ]),
    );
    expect(kept.blocks.get("foundationsCompulsory")?.counted).toBeCloseTo(15, 10);
    expect(kept.blocks.get("machineLearning")?.counted).toBeCloseTo(18, 10);
    const sum90 = ["foundationsCompulsory", "foundations", "psychometrics", "econometrics", "machineLearning"].reduce(
      (total, id) => total + (kept.blocks.get(id)?.counted ?? 0),
      0,
    );
    expect(sum90).toBeCloseTo(90, 10);
  });
});
