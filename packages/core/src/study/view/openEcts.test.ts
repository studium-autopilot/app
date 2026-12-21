/** What the model plan's block entries still lack when the student's modules don't split the way the plan does. */
import { describe, expect, it } from "vitest";
import bscBiologie from "../../../data/catalogs/bsc-biologie-po2024.json";
import type { ModelPlanEntry, ProgrammeCatalog } from "../rules/types";
import { profile, studyData } from "../testFixtures";
import { openEcts, planEntries } from "./modelPlan";
import { studyProgress } from "./progress";

const today = "2026-10-18";
const block = (studySemester: number, ects: number, blocks = ["wp"]): ModelPlanEntry => ({
  kind: "block",
  studySemester,
  ects,
  blocks,
});
const at = (studySemester: number | null, ...ects: number[]) => ({
  studySemester,
  chosen: ects.map((value) => ({ block: "wp", ects: value })),
});
const asObject = (open: Map<number, unknown>) => Object.fromEntries(open);

describe("openEcts", () => {
  const plan = [block(4, 7), block(5, 8)];

  it("lets a module larger than its semester's entry cover the block's entry in another semester", () => {
    expect(asObject(openEcts(plan, [at(4, 15), at(5)]))).toEqual({});
    expect(asObject(openEcts(plan, [at(4, 9), at(5, 6)]))).toEqual({});
    expect(asObject(openEcts(plan, [at(4), at(5, 15)]))).toEqual({});
  });

  it("shows what a block still lacks in its later entries", () => {
    expect(asObject(openEcts(plan, [at(4, 9), at(5)]))).toEqual({ 5: [{ blocks: ["wp"], ects: 6 }] });
    expect(asObject(openEcts(plan, [at(4), at(5)]))).toEqual({
      4: [{ blocks: ["wp"], ects: 7 }],
      5: [{ blocks: ["wp"], ects: 8 }],
    });
  });

  it("fills a semester's own entries first, and never with another block's modules", () => {
    const two = [block(4, 6), block(5, 6), block(5, 6, ["other"])];
    expect(asObject(openEcts(two, [at(4, 12), { studySemester: 5, chosen: [{ block: "wp", ects: 6 }] }]))).toEqual({
      5: [{ blocks: ["other"], ects: 6 }],
    });
  });

  it("counts a module planned outside the study time toward its block", () => {
    expect(asObject(openEcts(plan, [at(4, 7), at(5), at(null, 8)]))).toEqual({});
  });
});

describe("Studienverlauf, B.Sc. Biologie (Schwerpunktmodule 24 in FS 5, 6 in FS 6)", () => {
  const bio = bscBiologie as unknown as ProgrammeCatalog;
  const data = (modules: { code: string; plannedSemester?: string }[]) =>
    studyData({
      catalog: bio,
      profile: profile({ track: "standard" }),
      modules: modules.map((m) => ({ status: "planned" as const, ...m })),
    });

  it("shows no open ECTS in FS 6 once FS 5 holds all 30", () => {
    expect(
      planEntries(bio, "standard")
        .filter((e) => e.kind === "block" && e.blocks.includes("focusModules"))
        .map((e) => [e.studySemester, e.ects]),
    ).toEqual([
      [5, 24],
      [6, 6],
    ]);
    const names = studyProgress(data([]), today).semesters.map((s) => s.entry);
    const fifth = names.find((s) => s.studySemester === 5)?.semester.name;
    const focus = ["Bio-EVE01", "Bio-EVE08", "Bio-FBB02"].map((code) => ({
      code,
      ...(fifth !== undefined ? { plannedSemester: fifth } : {}),
    }));
    const progress = studyProgress(data(focus), today);
    const open = (n: number) =>
      progress.semesters
        .find((s) => s.entry.studySemester === n)
        ?.open.filter((o) => o.blocks.includes("focusModules"));
    expect(open(5)).toEqual([]);
    expect(open(6)).toEqual([]);
  });
});
