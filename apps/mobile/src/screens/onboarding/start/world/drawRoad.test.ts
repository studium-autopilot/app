import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SkSurface, Skia as SkiaApi } from "@shopify/react-native-skia";
import { beforeAll, describe, expect, it } from "vitest";
import { lookOf, themeFor } from "../../../../ui/tokens";
import { atRest } from "./atRest";
import { drawRoad } from "./drawRoad";
import { drawTall } from "./flags";
import { road, TODAY } from "./fixtures";
import type { WorldFonts } from "./fonts";
import { worldInk } from "./ink";
import { layNames } from "./names";
import { worldPaints } from "./paints";
import { roadArt } from "./recordRoad";
import { landed, shotOf, type Frame } from "./shots";
import { skiaInNode, strength } from "./skiaInNode";
import { drawHaze } from "./sky";
import type { WorldView } from "./view";

const FRAME: Frame = { width: 390, height: 844, top: 59, bottom: 34, names: 210, large: false, wide: false };
const FONT = fileURLToPath(new URL("../../../../../assets/fonts/VollkornLF-Medium.ttf", import.meta.url));
let api: typeof SkiaApi;
let fonts: WorldFonts;

beforeAll(async () => {
  api = await skiaInNode();
  const face = api.Typeface.MakeFreeTypeFaceFromData(api.Data.fromBytes(new Uint8Array(readFileSync(FONT))));
  fonts = (_face, size) => api.Font(face ?? undefined, size);
});

/** A frame as the screen gets it. */
function frame(look: "light" | "dark", step: "start" | "login" | "semester", more: Partial<WorldView> = {}): SkSurface {
  const ink = worldInk(themeFor(lookOf(look, "obsidian")));
  const at = { ...FRAME, density: 1, ms: Date.UTC(2026, 10, 11, 9), month: 11, minute: 600 };
  const paints = worldPaints(api, ink, fonts, at);
  const flags = [{ date: TODAY, kind: "deadline" as const, minute: 900 }];
  const art = roadArt(api, road({ flags }), { ink, fonts, paints }, 68);
  const surface = api.Surface.Make(FRAME.width, FRAME.height)!;
  const canvas = surface.getCanvas();
  const view = atRest(FRAME, shotOf(step, FRAME, { today: 2, lane: 0, words: 300 }).cam, more);
  drawRoad(canvas, art, paints, view, 0);
  drawHaze(canvas, paints, view);
  drawTall(canvas, art, paints, view, 0);
  surface.flush();
  return surface;
}

const pixels = (surface: SkSurface) => surface.makeImageSnapshot().readPixels() as Uint8Array;
/** Share of the pixels in which two frames differ. */
function differs(a: SkSurface, b: SkSurface): number {
  const [one, two] = [pixels(a), pixels(b)];
  let count = 0;
  for (let i = 0; i < one.length; i += 4) if (one[i] !== two[i] || one[i + 1] !== two[i + 1]) count++;
  return count / (one.length / 4);
}

describe("a frame of the road", () => {
  it.each(["light", "dark"] as const)("stands on the page's colour with the road under the town (%s)", (look) => {
    const bare = frame(look, "start", { boxes: 0, flags: 0 });
    const whole = frame(look, "start");
    expect(differs(whole, frame(look, "start"))).toBe(0);
    expect(differs(whole, bare)).toBeGreaterThan(0.03);
  });

  it("gives way to the programmes and is blue where one is chosen", () => {
    const measure = (text: string) => text.length * 12;
    const list = layNames(
      ["Biologie", "Chemie", "Physik"].map((name) => ({ key: name, kind: "name", name, degree: "B.Sc.", meta: null })),
      { large: measure, small: measure, fine: measure, degree: measure, meta: measure },
      1,
      null,
    );
    const shown = frame("light", "semester", { names: 1, list, sky: 0 });
    expect(differs(shown, frame("light", "semester", { sky: 0 }))).toBeGreaterThan(0.1);
    const chosen = frame("light", "semester", { names: 1, list, sky: 0, lit: 1, chosen: 1 });
    expect(differs(shown, chosen)).toBeGreaterThan(0.02);
  });

  it("leaves this week alone as it comes down on Heute", () => {
    const grid = { x: 40, y: 480, width: 340 };
    const cam = landed(FRAME, 0, 9, { grid, column: 68, tall: 330 });
    const over = (alone: number, boxes = 9) => frame("light", "semester", { haze: 0, flags: 0, boxes, cam, alone });
    /** How much lies where Heute has its greeting and its picture, above this week's first hour. */
    const above = (surface: SkSurface) => strength(surface.makeImageSnapshot(), 0, (grid.y - 60) / FRAME.height);
    expect(above(over(0))).toBeGreaterThan(0.2);
    expect(above(over(0.5))).toBeLessThan(above(over(0)) * 0.6);
    expect(above(over(1))).toBe(0);
    expect(differs(over(1), over(1, 0))).toBeGreaterThan(0.005);
  });

  it("lifts the weeks in turn while the university answers", () => {
    const still = frame("light", "login");
    expect(differs(still, frame("light", "login", { swell: 1, wave: 0.3 }))).toBeGreaterThan(0.01);
  });
});
