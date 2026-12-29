import type { GradeScale, OverallGrade } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { layersOf } from "../scene/drawing";
import { lightAt } from "../scene/light";
import { hillFrame } from "./hillFrame";
import { hillView } from "./hillModel";
import { birdShapes, hillShapes, valleyShapes } from "./landShapes";
import { GATE, heightAt } from "./trail";
import { studentShapes, walkShapes } from "./walkShapes";

const GRADES: GradeScale = { steps: [1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4, 5], passedUpTo: 4, decimals: 2 };
const POINTS: GradeScale = { kind: "points", max: 18, passedFrom: 4, decimals: 2, toGrade: [{ from: 0, grade: 5 }] };
const overall = (grade: number | null, more: Partial<OverallGrade> = {}): OverallGrade => ({
  grade,
  groups: [],
  invalid: [],
  missing: [],
  ...more,
});

describe("where a grade stands", () => {
  it("goes up from left to right the better it is, on either scale", () => {
    const places = (scale: GradeScale, grades: number[]) => grades.map((g) => hillView(overall(g), null, scale).here);
    const german = places(GRADES, [4, 3.4, 2.16, 1.3, 1]);
    const points = places(POINTS, [4, 8.5, 10.33, 14, 18]);
    for (const list of [german, points]) expect(list).toEqual([...list].sort((a, b) => a - b));
    expect(german[0]).toBe(points[0]);
    expect(german[4]).toBe(points[4]);
    expect(heightAt(german[4] ?? 0)).toBeGreaterThan(heightAt(german[0] ?? 0));
  });

  it("rises all the way, so no better grade ever stands lower", () => {
    for (let x = GATE; x < 188; x += 1) expect(heightAt(x + 1)).toBeGreaterThan(heightAt(x));
  });

  it("marks the scale's grades, the ends with their numbers", () => {
    expect(hillView(overall(2), null, GRADES).signs.map(({ text }) => text)).toEqual(["4,0", "3,0", "2,0", "1,0"]);
    const points = hillView(overall(9), null, POINTS).signs.map(({ text }) => text);
    expect(points).toEqual(["4", "7", "10", "13", "16", "18"]);
  });
});

describe("the words", () => {
  it("say the grade and the goal, and a tick once it is reached", () => {
    const open = hillView(overall(2.16), 2, GRADES);
    expect([open.title, ...open.lines, open.goalLine]).toEqual(["2,16", "Gesamtnote", "Ziel 2,0"]);
    expect(open.label).toBe("Gesamtnote 2,16 · Ziel 2,0");
    const done = hillView(overall(1.9), 2, GRADES);
    expect(done.goalLine).toBe("Ziel 2,0 ✓");
    expect(done.label).toBe("Gesamtnote 1,90 · Ziel 2,0 erreicht");
    expect(hillView(overall(14.5), 14, POINTS)).toMatchObject({ title: "14,50 P.", reached: true });
    expect(hillView(overall(13.5), 14, POINTS).reached).toBe(false);
  });

  it("measures the grade as it is shown: 2,004 is 2,00", () => {
    expect(hillView(overall(2.004), 2, GRADES)).toMatchObject({ title: "2,00", reached: true });
  });

  it("wait at the foot without a grade, the flag ahead", () => {
    const view = hillView(overall(null), 2, GRADES);
    expect(view).toMatchObject({
      title: "noch keine Note",
      inWords: true,
      goalLine: "Ziel 2,0",
      here: GATE,
      reached: false,
    });
    expect(view.goal).toBeGreaterThan(GATE);
  });

  it("name what is missing instead of a goal, and no flag stands unexplained", () => {
    const view = hillView(overall(null, { missing: ["J1"] }), 2, GRADES);
    expect(view).toMatchObject({ lines: ["Gesamtnote", "1 Note fehlt"], goalLine: null, goal: null });
    const mixed = hillView(overall(null, { mixedScales: true }), 2, GRADES);
    expect(mixed).toMatchObject({ title: "keine Gesamtnote", lines: [], goalLine: null, goal: null });
  });
});

describe("the picture", () => {
  const lights = [lightAt({ altitude: 40, rising: true }), lightAt({ altitude: -20, rising: false })];

  it("draws every month, light, size and grade with whole paths", () => {
    for (const [width, height] of [
      [176, 156],
      [316, 176],
    ] as const)
      for (const light of lights)
        for (let month = 1; month <= 12; month++)
          for (const grade of [null, 4, 2.16, 1]) {
            const frame = hillFrame(width, height);
            const view = hillView(overall(grade), 2, GRADES);
            const shapes = [
              ...birdShapes(frame, light),
              ...valleyShapes(frame, light),
              ...hillShapes(frame, light, month),
              ...walkShapes(frame, light, { ...view, month }).shapes,
              ...studentShapes(frame, light, view.here, month, view.reached),
            ];
            expect(new Set(shapes.map(({ key }) => key)).size).toBe(shapes.length);
            for (const { key, d } of shapes) expect(d, key).toMatch(/^M(?!.*(NaN|undefined|Infinity))/);
          }
  });

  it("draws nothing endless for a page out of sight", () => {
    for (const light of lights) expect(hillShapes(hillFrame(0, 0), light, 6).length).toBeGreaterThan(0);
  });

  it("turns the flag away from a student who passed it", () => {
    const [light] = lights;
    if (!light) throw new Error("no light");
    const cloth = (reached: boolean) =>
      walkShapes(hillFrame(176, 156), light, { here: 90, goal: 80, reached, signs: [], month: 6 }).shapes.find(
        ({ key }) => key === "goalCloth",
      )?.d;
    expect(cloth(true)).not.toBe(cloth(false));
  });

  it("is few layers: the birds, the land, the flag", () => {
    const [light] = lights;
    if (!light) throw new Error("no light");
    const frame = hillFrame(176, 156);
    const walk = walkShapes(frame, light, { ...hillView(overall(2.16), 2, GRADES), month: 12 });
    expect(layersOf([...birdShapes(frame, light), ...hillShapes(frame, light, 12), ...walk.shapes])).toHaveLength(3);
  });
});
