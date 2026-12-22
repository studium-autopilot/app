/** ECTS and the Orientierungsprüfung on EcoBA. */
import { describe, expect, it } from "vitest";
import type { ModuleState } from "../plan/status";
import { forTrack } from "../catalog/lookup";
import { catalog, profile, state, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { ectsSummary, type OwnCourse } from "./ects";

const today = "2026-10-18";
const summary = (modules: ModuleState[], courses: OwnCourse[] = [], p = profile()) =>
  ectsSummary(studyData({ modules, courses, profile: p }), today);
const orientation = (modules: ModuleState[], p = profile()) => {
  const result = summary(modules, [], p).orientation;
  if (!result) throw new Error("EcoBA has an Orientierungsprüfung");
  return result;
};

describe("ECTS", () => {
  it("counts passed and recognised modules, not running or additional ones", () => {
    const result = summary([
      state("B110", { status: "passed" }),
      state("S110", { status: "recognised" }),
      state("E101", { status: "running" }),
      state("B180", { status: "passed", additional: true }),
      state("SQ888", { status: "passed" }),
    ]);
    expect(result).toMatchObject({ earned: 12, total: 180, additional: 6, additionalMax: 30 });
    expect(result.blocks.find((b) => b.block === "compulsory")).toEqual({
      block: "compulsory",
      earned: 12,
      done: 12,
      min: 84,
      max: 84,
    });
  });

  it("counts key-skills courses up to 9 while SQ100 is open, then only SQ100 itself; older rows count there", () => {
    const courses = [
      { id: "a", title: "Spanisch A1", ects: 6, passed: true },
      { id: "b", title: "Rhetorik", ects: 4, passed: true },
      { id: "c", title: "Praktikum", ects: 3, passed: false },
    ];
    const open = summary([state("B110", { status: "passed" })], courses);
    expect(open.earned).toBe(15);
    expect(open.courses).toEqual([{ block: "keySkills", passed: 10, counted: 9, max: 9 }]);
    const done = summary([state("SQ100", { status: "passed" })], courses);
    expect(done.earned).toBe(9);
    expect(done.courses[0]).toMatchObject({ counted: 0 });
  });

  it("counts toward the total only what a block of the track takes, as the blocks add up", () => {
    const economics = forTrack(catalog.rules, "economics");
    const ownOnly = {
      ...catalog,
      rules: {
        ...catalog.rules,
        economics: { ...economics, blocks: economics.blocks.filter((b) => b.pool.kind === "own") },
      },
    };
    const result = ectsSummary(studyData({ catalog: ownOnly, modules: [state("B110", { status: "passed" })] }), today);
    expect(result.earned).toBe(result.blocks.reduce((total, block) => total + block.earned, 0));
    expect(result.earned).toBe(0);
  });

  it("skips module states the catalog doesn't know", () => {
    expect(summary([state("X999", { status: "passed" })]).earned).toBe(0);
  });

  it("ignores non-positive ECTS on own courses", () => {
    const courses: OwnCourse[] = [
      { id: "neg", title: "Fehler", ects: -6, passed: true },
      { id: "zero", title: "Leer", ects: 0, passed: true },
      { id: "ok", title: "Spanisch", ects: 6, passed: true },
    ];
    const result = summary([], courses);
    expect(result.earned).toBe(6);
    expect(result.courses).toEqual([{ block: "keySkills", passed: 6, counted: 6, max: 9 }]);
  });

  it("is never complete while a composed degree is missing a part", () => {
    const economics = forTrack(catalog.rules, "economics");
    const tiny: typeof catalog = {
      ...catalog,
      composition: {
        frame: "krpo2021",
        parts: [{ id: catalog.id, role: "major", name: "EcoBA", department: "wiwi" }],
        missing: ["minor"],
      },
      rules: {
        ...catalog.rules,
        economics: {
          ...economics,
          totalEcts: 6,
          blocks: [
            { id: "compulsory", name: "Pflicht", ects: { min: 6, max: 6 }, pool: { kind: "modules", codes: ["B110"] } },
          ],
          sums: [],
        },
      },
    };
    const result = ectsSummary(studyData({ catalog: tiny, modules: [state("B110", { status: "passed" })] }), today);
    expect(result).toMatchObject({ earned: 6, total: 6, complete: false });
  });
});

describe("Orientierungsprüfung", () => {
  it("is counted in ECTS (24 from the six modules), capped at the requirement", () => {
    const two = orientation([
      state("B110", { status: "passed" }),
      state("S100", { status: "recognised" }),
      state("B180", { status: "passed" }),
    ]);
    expect(two).toMatchObject({ ects: 12, required: 24, passed: ["B110", "S100"], met: false });
    const all = orientation(
      ["B110", "S100", "S110", "E101", "S111", "B200"].map((code) => state(code, { status: "passed" })),
    );
    expect(all).toMatchObject({ ects: 24, met: true });
  });

  it("needs each group's share where the rule has groups; without groups the total alone decides, as before", () => {
    const four = ["B110", "S100", "S110", "E101"].map((code) => state(code, { status: "passed" }));
    expect(orientation(four)).toMatchObject({ ects: 24, met: true });
    // Invented groups on EcoBA's rule: 6 ECTS from the first three modules, 12 from the other three.
    const groups = [
      { modules: ["B110", "S100", "S110"], requiredEcts: 6 },
      { modules: ["E101", "S111", "B200"], requiredEcts: 12 },
    ];
    const rules = Object.fromEntries(
      Object.entries(catalog.rules).map(([id, r]) => [
        id,
        r.orientation ? { ...r, orientation: { ...r.orientation, groups } } : r,
      ]),
    );
    const grouped = (modules: ModuleState[]) =>
      ectsSummary(studyData({ catalog: { ...catalog, rules }, modules }), today).orientation;
    // 24 ECTS, but the second group has 6 of its 12: 18 count until it has them.
    expect(grouped(four)).toMatchObject({ ects: 18, required: 24, met: false });
    expect(grouped([...four, state("S111", { status: "passed" })])).toMatchObject({ ects: 24, met: true });
  });

  it("is due at the end of the 4th study semester, with the four-week resit grace (BRPO § 26 (6))", () => {
    expect(orientation([])).toMatchObject({ deadline: "2028-09-30", resitGraceUntil: "2028-10-28" });
    expect(orientation([], profile({ studyStart: "SS 2027" })).deadline).toBe("2029-03-31");
  });

  it("moves with a leave semester, as does the FS-9 limit", () => {
    const leave = profile({ leaveSemesters: ["SS 2027"] });
    expect(orientation([], leave).deadline).toBe("2029-03-31");
    expect(summary([]).finalDeadline).toBe("2031-03-31");
    expect(summary([], [], leave).finalDeadline).toBe("2031-09-30");
  });

  it("has no deadline for all exams and no cap on additional modules where the ordinance sets none", () => {
    const rules = Object.fromEntries(
      Object.entries(catalog.rules).map(([id, r]) => [id, { ...r, maxStudySemesters: null, additionalMaxEcts: null }]),
    );
    const unbounded = studyData({ catalog: { ...catalog, rules } });
    expect(ectsSummary(unbounded, today)).toMatchObject({ finalDeadline: null, additionalMax: null });
    expect(studyProgress(unbounded, today).milestones.map((m) => m.kind)).not.toContain("allExams");
    expect(studyProgress(studyData(), today).milestones.map((m) => m.kind)).toContain("allExams");
  });

  it("uses the earliest unmet part's deadline for combined orientation when one part is already met", () => {
    const economics = forTrack(catalog.rules, "economics");
    const withParts: typeof catalog = {
      ...catalog,
      rules: {
        ...catalog.rules,
        economics: {
          ...economics,
          parts: [
            {
              track: "economics",
              blocks: ["compulsory"],
              totalEcts: 84,
              orientation: { modules: ["B110"], requiredEcts: 6, deadlineStudySemester: 2 },
            },
            {
              track: "economics",
              blocks: ["focus"],
              totalEcts: 75,
              orientation: { modules: ["S100"], requiredEcts: 6, deadlineStudySemester: 4 },
            },
          ],
        },
      },
    };
    const neither = ectsSummary(studyData({ catalog: withParts, modules: [] }), today).orientation;
    expect(neither).toMatchObject({ met: false, deadline: "2027-09-30", resitGraceUntil: "2027-10-28" });
    const firstMet = ectsSummary(
      studyData({ catalog: withParts, modules: [state("B110", { status: "passed" })] }),
      today,
    ).orientation;
    expect(firstMet).toMatchObject({ met: false, deadline: "2028-09-30", resitGraceUntil: "2028-10-28" });
    const bothMet = ectsSummary(
      studyData({
        catalog: withParts,
        modules: [state("B110", { status: "passed" }), state("S100", { status: "passed" })],
      }),
      today,
    ).orientation;
    expect(bothMet).toMatchObject({ met: true, deadline: "2027-09-30", resitGraceUntil: "2027-10-28" });
  });
});
