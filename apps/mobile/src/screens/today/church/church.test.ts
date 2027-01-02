import { bundledCatalog, publishedCalendar, type ModuleState, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { lightAt } from "../scene/light";
import { layersOf } from "../scene/drawing";
import { churchShapes } from "./churchShapes";
import { pile } from "./yardShapes";
import { isBuilt, laidStones, PARTS, STONES, wallOf } from "./stones";
import { newStones } from "./useNewStones";
import { waitingModules } from "./waiting";

const noon = lightAt({ altitude: 40, rising: true });
const night = lightAt({ altitude: -20, rising: false });

/** As wide as an iPhone's card, and an iPad's: each thing's own measure in it. */
const SIZES = [
  { width: 357, height: 170, s: 0.63, ground: 170, left: 130 },
  { width: 912, height: 164, s: 0.86, ground: 164, left: 365 },
] as const;
const [frame] = SIZES;
const draw = (laid: number, month = 11) => churchShapes(frame, noon, { laid, minute: 745, month });
const keys = (laid: number) => draw(laid).map(({ key }) => key);

describe("the stones", () => {
  it("are 180, one for each credit of a bachelor's degree", () => {
    expect(STONES).toHaveLength(180);
    expect(STONES[179]?.part).toBe("spire");
  });

  it("fill their part's wall without a gap or an overlap", () => {
    for (const part of Object.keys(PARTS) as (keyof typeof PARTS)[]) {
      const { from, to, foot, top } = PARTS[part];
      const area = STONES.filter((stone) => stone.part === part).reduce((sum, { w, tall }) => sum + w * tall, 0);
      expect(area).toBeCloseTo((to - from) * (top - foot), 6);
    }
  });

  it("lie one per credit, and in a longer or shorter degree by its share", () => {
    expect(laidStones(51, 180, false)).toBe(51);
    expect(laidStones(60, 120, false)).toBe(90);
    expect(laidStones(7.5, 180, false)).toBe(7);
  });

  it("show the first credits at once and keep the last stone for the finished degree", () => {
    expect(laidStones(0, 180, false)).toBe(0);
    expect(laidStones(1, 240, false)).toBe(1);
    expect(laidStones(180, 180, false)).toBe(179);
    expect(laidStones(180, 180, true)).toBe(180);
  });

  it("raise the choir, then the nave, then the tower", () => {
    expect(wallOf("choir", 39)).toBeLessThan(PARTS.choir.top);
    expect(isBuilt("choir", 40)).toBe(true);
    expect(wallOf("nave", 40)).toBe(0);
    expect(isBuilt("nave", 112)).toBe(true);
    expect(wallOf("tower", 112)).toBe(0);
    expect(isBuilt("belfry", 179)).toBe(true);
  });
});

describe("new stones", () => {
  it("fall where credits were added since the student last looked", () => {
    const { shown, falling } = newStones(51, 57);
    expect(shown).toBe(51);
    expect(falling).toEqual(STONES.slice(51, 57));
  });

  it("are at most twelve: a first sync doesn't rain a church", () => {
    const { shown, falling } = newStones(0, 100);
    expect(shown).toBe(88);
    expect(falling).toHaveLength(12);
  });

  it("don't fall when a credit goes away, and never the spire", () => {
    expect(newStones(57, 51)).toEqual({ shown: 51, falling: [] });
    expect(newStones(179, 180).falling).toEqual([]);
  });
});

describe("the picture", () => {
  it("draws every stage with whole paths, in any size and light", () => {
    for (const size of SIZES)
      for (const light of [noon, night])
        for (let laid = 0; laid <= 180; laid += 1) {
          const shapes = churchShapes(size, light, { laid, minute: 700, month: 1 });
          expect(new Set(shapes.map(({ key }) => key)).size).toBe(shapes.length);
          for (const { key, d } of shapes)
            expect(d, `${key} at ${laid}`).toMatch(/^M[^a-z]*[\d.]+(?!.*(NaN|undefined|Infinity))/);
        }
  });

  it("shows what is still to come as a plan until the last stone lies, then the bunting", () => {
    expect(keys(0)).toContain("plan");
    expect(keys(179)).toContain("plan");
    expect(keys(179)).not.toContain("bunting0");
    expect(keys(180)).toContain("bunting0");
    for (const gone of ["plan", "mast", "poles", "mason"]) expect(keys(180)).not.toContain(gone);
  });

  it("lays a hewn block for every module of the semester, six at most", () => {
    const blocks = (waiting: number) =>
      pile(frame, noon, waiting)
        .find(({ key }) => key === "pile")
        ?.d.match(/M/g)?.length ?? 0;
    expect([0, 1, 5, 6, 9].map(blocks)).toEqual([0, 1, 5, 6, 6]);
  });

  it("parts the drawing only where something moves", () => {
    const layers = layersOf(draw(51));
    expect(layers.map(({ move }) => move?.kind)).toEqual([undefined, "rope", undefined, "arm"]);
    expect(layersOf(draw(180))).toHaveLength(1);
  });

  it("has snow on its roof in winter", () => {
    const roof = (month: number) => draw(180, month).find(({ key }) => key === "naveRoof")?.fill;
    expect(roof(1)).not.toBe(roof(11));
  });
});

describe("the blocks that wait", () => {
  const catalog = bundledCatalog();
  const study = (modules: readonly ModuleState[]): StudyData =>
    ({
      catalog,
      calendar: publishedCalendar(),
      profile: { firstName: "", programme: "ecoba", track: "undecided", studyStart: "WS 2026/27", leaveSemesters: [] },
      modules,
      courses: [],
      events: [],
      eventStates: [],
    }) as unknown as StudyData;

  it("are the running semester's modules, less what is passed", () => {
    const all = waitingModules(study([]), "2026-12-14");
    expect(all).toBeGreaterThan(0);
    const [module] = catalog.modules;
    const planned = { code: module!.code, status: "planned", plannedSemester: "WS 2026/27" } as ModuleState;
    const before = waitingModules(study([planned]), "2026-12-14");
    expect(waitingModules(study([{ ...planned, status: "passed" }]), "2026-12-14")).toBe(before - 1);
  });
});
