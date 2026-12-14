/**
 * A value in juristischen Punkten reaches the snapshot only in a `points` field, never as a grade, which a reader that knows no
 * scale takes for a German grade (docs/connector.md › Snapshot): a Nebenfach in Punkten on its own and beside a Hauptfach in
 * German grades, with the invented catalogs of `pointsFixtures`.
 */
import { describe, expect, it } from "vitest";
import { composedCatalog } from "../study/catalog/compose";
import { KRPO_2021 } from "../study/catalog/frames/krpo2021";
import type { ModuleState } from "../study/plan/status";
import { HF_GERMAN, NF_POINTS } from "../study/pointsFixtures";
import { profile, studyData } from "../study/testFixtures";
import { agentModules, agentProgress } from "./progress";

const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const TODAY = "2026-12-14";

describe("the snapshot of a Nebenfach in Punkten", () => {
  it("on its own carries its grades, Gesamtnote, Zielnote and outlook in Punkten, none of them as a German grade", () => {
    const data = studyData({ catalog: NF_POINTS, profile: profile({ track: "standard", targetGrade: 10 }), modules: [passed("J1", 11)] });
    const j1 = agentModules(data).find((m) => m.code === "J1");
    expect(j1).toMatchObject({ points: 11 });
    expect(j1).not.toHaveProperty("grade");
    const { grade } = agentProgress(data, TODAY);
    // J2's 40 CP need 9,5 Punkte for a Gesamtnote of 10: (20 · 11 + 40 · 9,5) / 60.
    expect(grade).toEqual({
      current: null,
      groups: [{ weight: 1, ects: 20, mean: null, points: 11 }],
      outlook: "none",
      points: { current: 11, target: 10, outlook: "needs", needs: 9.5 },
    });
  });

  it("beside a Hauptfach in German grades has no Gesamtnote and gives each Fachnote on its own scale", () => {
    const degree = composedCatalog(KRPO_2021, [HF_GERMAN, NF_POINTS], []);
    const states = [passed("H1", 1.7), passed("H2", 2.3), passed("HBA", 1.3), passed("J1", 11), passed("J2", 9.25)];
    const data = studyData({ catalog: degree, profile: profile({ track: "standard", targetGrade: 2.0 }), modules: states });
    const modules = agentModules(data);
    expect(modules.find((m) => m.code === "H1")).toMatchObject({ grade: 1.7 });
    expect(modules.find((m) => m.code === "J1")).toMatchObject({ points: 11 });
    expect(modules.find((m) => m.code === "J1")).not.toHaveProperty("grade");
    const { grade } = agentProgress(data, TODAY);
    // No Gesamtnote while a Fachnote is in Punkten (docs/study-model.md › Grade scales), so no Zielnote or outlook either; the
    // Fachnoten are cut on their own scales: (54 · 1,7 + 33 · 2,3 + 12 · 1,3) / 99 = 1,85…, (20 · 11 + 40 · 9,25) / 60 = 9,83….
    expect(grade).toEqual({
      current: null,
      groups: [
        { weight: expect.any(Number), ects: 99, mean: expect.closeTo(1.8515, 3) },
        { weight: expect.any(Number), ects: 60, mean: null, points: expect.closeTo(9.8333, 3) },
      ],
      outlook: "none",
      mixedScales: true,
      parts: [
        { name: "Hauptfach", grade: 1.85, weight: expect.closeTo(99 / 159, 6), ects: 99 },
        { name: "Jura", points: 9.83, weight: expect.closeTo(60 / 159, 6), ects: 60 },
      ],
    });
  });
});
