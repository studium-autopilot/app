import type { Skia as SkiaApi } from "@shopify/react-native-skia";
import { beforeAll, describe, expect, it } from "vitest";
import { sceneryOf, townHigh, type Scenery, type SceneryAt } from "./scenery";
import { skiaInNode, strength } from "./skiaInNode";

const AT: SceneryAt = {
  width: 390,
  height: 844,
  density: 1,
  ms: Date.UTC(2026, 9, 14, 13),
  month: 10,
  minute: 900,
};
let api: typeof SkiaApi;

beforeAll(async () => {
  api = await skiaInNode();
});

describe("the scenery", () => {
  const look = { light: { night: false, page: "#f6f4ef" }, dark: { night: true, page: "#10151c" } };
  const made = (kind: keyof typeof look, at: Partial<SceneryAt> = {}): Scenery =>
    sceneryOf(api, look[kind], { ...AT, ...at });

  it.each(["light", "dark"] as const)("paints the town on the ground and lets the river run out (%s)", (kind) => {
    const { front } = made(kind).town;
    const ground = 1 - front.foot / front.height;
    expect(strength(front.image, 0, 0.1)).toBeLessThan(0.1);
    expect(strength(front.image, ground - 0.05, ground)).toBeGreaterThan(0.9);
    expect(strength(front.image, ground, ground + 0.05)).toBeGreaterThan(0.9);
    expect(strength(front.image, 0.98, 1)).toBeLessThan(0.1);
  });

  it("is as sharp as it is asked to be and reaches past both edges of the screen", () => {
    const { front } = made("light", { density: 2 }).town;
    expect(front.whole.width).toBe(2 * (AT.width + 2 * front.over));
    expect(front.whole.height).toBe(2 * front.height);
  });

  it("stands smaller on a low screen and larger on a wide one", () => {
    const phone = townHigh({ width: 390, height: 844 });
    expect(townHigh({ width: 390, height: 600 })).toBeLessThan(phone);
    expect(townHigh({ width: 1200, height: 820 })).toBeGreaterThan(phone);
  });
});
