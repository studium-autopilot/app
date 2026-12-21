/**
 * The snapshot names no grade scale, so no value in juristischen Punkten reaches it as a grade (docs/connector.md › Snapshot): a
 * Nebenfach in Punkten on its own and beside a Hauptfach in German grades, with the invented catalogs of `pointsFixtures`.
 */
import { describe, expect, it } from "vitest";
import { composedCatalog } from "../study/catalog/compose";
import { KRPO_2021 } from "../study/catalog/frames/krpo2021";
import type { ModuleState } from "../study/plan/status";
import { targetOutlook } from "../study/rules/targetOutlook";
import { HF_GERMAN, NF_POINTS } from "../study/pointsFixtures";
import { profile, studyData } from "../study/testFixtures";
import { agentModules, agentProgress } from "./progress";

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const TODAY = "2026-12-14";

describe("the snapshot of a Nebenfach in Punkten", () => {
  it("on its own carries no grade, mean, Zielnote or outlook in Punkten", () => {
    const data = studyData({ catalog: NF_POINTS, profile: profile({ track: "standard", targetGrade: 10 }), modules: [passed("J1", 11)] });
    // Without the guard: J1 11, current 11, group mean 11, target 10, needs 9,5.
    expect(targetOutlook(NF_POINTS, data.modules, "standard", 10)).toEqual({ kind: "needs", average: 9.5 });
    expect(agentModules(data).find((m) => m.code === "J1")).not.toHaveProperty("grade");
    const { grade } = agentProgress(data, TODAY);
    expect(grade).toEqual({ current: null, groups: [{ weight: 1, ects: 20, mean: null }], outlook: "none" });
  });

  it("beside a Hauptfach in German grades keeps the German values, withholds the Nebenfach's and has no Gesamtnote", () => {
    const degree = composedCatalog(KRPO_2021, [HF_GERMAN, NF_POINTS], []);
    const states = [passed("H1", 1.7), passed("H2", 2.3), passed("HBA", 1.3), passed("J1", 11), passed("J2", 9.25)];
    const data = studyData({ catalog: degree, profile: profile({ track: "standard", targetGrade: 2.0 }), modules: states });
    const modules = agentModules(data);
    expect(modules.find((m) => m.code === "H1")?.grade).toBe(1.7);
    expect(modules.find((m) => m.code === "J1")).not.toHaveProperty("grade");
    const { grade } = agentProgress(data, TODAY);
    // No Gesamtnote while a Fachnote is in Punkten (docs/study-model.md › Grade scales), so no Zielnote or outlook either; the
    // Hauptfach's group keeps its German mean, the Nebenfach's (9,83 Punkte) is withheld.
    expect(grade).toEqual({ current: null, groups: [{ weight: expect.any(Number), ects: 99, mean: expect.closeTo(1.8515, 3) }, { weight: expect.any(Number), ects: 60, mean: null }], outlook: "none" });
  });
});
