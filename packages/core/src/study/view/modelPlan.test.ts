import { describe, expect, it } from "vitest";
import { PROGRAMMES, bundledCatalog } from "../catalog/registry";
import { catalog, profile, state, studyData } from "../testFixtures";
import { modelPlanColumns, openEcts, planEntries, sharedStudySemesters, spreadParts } from "./modelPlan";
import { studyProgress } from "./progress";

const semesters = (entries: ReturnType<typeof planEntries>) => [...new Set(entries.map((e) => e.studySemester))];

describe("model plan", () => {
  it("follows the chosen track, and while the choice is open only the semesters every track plans alike", () => {
    expect(sharedStudySemesters(catalog)).toEqual([1, 2, 6]);
    expect(semesters(planEntries(catalog, "economics"))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(semesters(planEntries(catalog, "open"))).toEqual([1, 2, 6]);
  });

  it("spreads a module over the semesters the plan gives it, and nothing for a module it names once", () => {
    const entries = planEntries(catalog, "economics");
    expect(spreadParts(entries, "SQ100")).toEqual([
      { studySemester: 4, ects: 3 },
      { studySemester: 5, ects: 6 },
    ]);
    expect(spreadParts(entries, "B110")).toEqual([]);
  });

  it("leaves open what the student's own modules in a semester don't cover, block by block in the plan's order", () => {
    const entries = planEntries(catalog, "none");
    expect(openEcts(entries, 3, [])).toEqual([
      { blocks: ["profileEconomics"], ects: 12 },
      { blocks: ["profileBusiness"], ects: 12 },
      { blocks: ["profileEconomics", "profileBusiness"], ects: 6 },
    ]);
    const chosen = [
      { block: "profileEconomics", ects: 6 },
      { block: "profileEconomics", ects: 12 },
      { block: "focus", ects: 6 },
    ];
    expect(openEcts(entries, 3, chosen)).toEqual([{ blocks: ["profileBusiness"], ects: 12 }]);
  });

  it("lays any track's plan out per study semester with the student's status and the Orientierungsprüfung marked", () => {
    const columns = modelPlanColumns(catalog, "economics", [state("B110", { status: "passed", grade: 1.7 })]);
    expect(columns.map((c) => c.ects)).toEqual([30, 30, 30, 30, 30, 30]);
    expect(columns[0]?.cells[0]).toEqual({ kind: "module", code: "B110", ects: 6, status: "passed", orientation: true });
    expect(columns[2]?.cells.at(-1)).toEqual({ kind: "block", blocks: ["focus"], ects: 12 });
    expect(modelPlanColumns(catalog, "physics", [])).toEqual([]);
  });
});

describe("Studienverlauf against the model plan", () => {
  it("shows a module the plan spreads in each of its semesters and the blocks' open ECTS", () => {
    const progress = studyProgress(studyData(), "2026-11-09");
    const fs = (n: number) => progress.semesters.find((s) => s.entry.studySemester === n);
    expect(fs(4)?.modules.find((m) => m.code === "SQ100")).toMatchObject({ ects: 3, part: true });
    expect(fs(5)?.modules.find((m) => m.code === "SQ100")).toMatchObject({ ects: 6, part: true });
    expect(fs(3)).toMatchObject({ plannedEcts: 18, open: [{ blocks: ["focus"], ects: 12 }] });
  });

  it("lets a focus module planned in a semester fill that semester's open ECTS, not the plan's sum", () => {
    const data = studyData({ modules: [state("B321", { status: "planned", plannedSemester: "WS 2027/28" })] });
    const third = studyProgress(data, "2026-11-09").semesters.find((s) => s.entry.studySemester === 3);
    expect(third).toMatchObject({ plannedEcts: 24, open: [{ blocks: ["focus"], ects: 6 }] });
  });

  it("keeps a module planned outside the study time in a column of its own", () => {
    const data = studyData({ modules: [state("B321", { status: "planned", plannedSemester: "WS 2035/36" })] });
    const last = studyProgress(data, "2026-11-09").semesters.at(-1);
    expect(last).toMatchObject({ entry: { studySemester: null }, plannedEcts: 6 });
    expect(last?.entry.semester.name).toBe("WS 2035/36");
  });

  it("adds up to the model plan in every semester of every programme and track: planned, suggested and open", () => {
    for (const programme of PROGRAMMES) {
      const programmeCatalog = bundledCatalog(programme.id);
      for (const track of programmeCatalog.tracks) {
        const rules = programmeCatalog.rules[track.id];
        const progress = studyProgress(studyData({ catalog: programmeCatalog, profile: profile({ track: track.id }) }), "2026-11-09");
        const columns = modelPlanColumns(programmeCatalog, track.id, []);
        for (const semester of progress.semesters) {
          const n = semester.entry.studySemester;
          const column = columns.find((c) => c.studySemester === n);
          if (n === null || !column || !rules) continue;
          const suggested = semester.modules.filter((m) => !m.inPlan && !m.additional).reduce((total, m) => total + m.ects, 0);
          const open = semester.open.reduce((total, o) => total + o.ects, 0);
          expect(`${programme.id} ${track.id} ${n}: ${semester.plannedEcts + suggested + open}`).toBe(`${programme.id} ${track.id} ${n}: ${column.ects}`);
        }
      }
    }
  });
});
