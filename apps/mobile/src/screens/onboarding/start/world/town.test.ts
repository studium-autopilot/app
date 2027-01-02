import { describe, expect, it } from "vitest";
import { RIVER } from "../../../../ui/tokens";
import { lightAt } from "../../../today/scene/light";
import { sunAt } from "../../../today/scene/sun";
import type { Brush } from "./brush";
import { drawHeavens, drawTown } from "./town";

interface Stroke {
  path: string;
  colour: string;
  opacity: number;
}

const DAY = Date.UTC(2026, 9, 14, 13);
const lightOf = (altitude: number) => lightAt({ ...sunAt(DAY), altitude });

function recorded(draw: (brush: Brush) => void): Stroke[] {
  const strokes: Stroke[] = [];
  draw({
    fill: (path, colour, opacity = 1) => strokes.push({ path, colour, opacity }),
    line: (path, colour, _width, opacity = 1) => strokes.push({ path, colour, opacity }),
  });
  return strokes;
}

const town = (altitude: number, month: number, minute = 900) =>
  recorded((brush) => drawTown(brush, { width: 390, base: 110, s: 1.18 }, lightOf(altitude), { month, minute }));

const lengthIn = (strokes: readonly Stroke[], colour: string) =>
  strokes.filter((stroke) => stroke.colour === colour).reduce((sum, stroke) => sum + stroke.path.length, 0);

describe("the town on the horizon", () => {
  it("says only whole paths and colours, in every month, by day and by night", () => {
    for (const altitude of [-14, -3, 5, 40])
      for (let month = 1; month <= 12; month++)
        for (const { path, colour, opacity } of town(altitude, month)) {
          expect(path).not.toMatch(/NaN|undefined|Infinity/);
          expect(colour).toMatch(/^#[0-9a-f]{6}$/i);
          expect(opacity).toBeGreaterThan(0);
        }
  });

  it("lights windows only once it is dark", () => {
    expect(lengthIn(town(40, 6), RIVER.glow)).toBe(0);
    expect(lengthIn(town(-14, 6), RIVER.glow)).toBeGreaterThan(0);
  });

  it("dresses the avenue for the month", () => {
    const said = (month: number) => JSON.stringify(town(40, month));
    expect(new Set([1, 5, 10].map(said)).size).toBe(3);
  });

  it("shows the time on the church clock", () => {
    const hands = (minute: number) => {
      const other = new Set(town(40, 6, 0).map((stroke) => stroke.path));
      return town(40, 6, minute).filter((stroke) => !other.has(stroke.path));
    };
    expect(hands(0)).toEqual([]);
    expect(hands(195)).toHaveLength(1);
    expect(hands(195 + 720)).toEqual(hands(195));
  });
});

describe("the sky over the town", () => {
  const sky = (altitude: number) =>
    recorded((brush) => drawHeavens(brush, 390, 500, 1.18, lightOf(altitude), { x: 300, y: 200 }));

  it("has clouds by day and stars at night", () => {
    expect(sky(40)).toHaveLength(6);
    expect(sky(-14)).toHaveLength(70);
  });

  it("keeps the stars among the words faint", () => {
    const among = sky(-14).filter(({ path }) => {
      const [x = 0, y = 0] = path.match(/-?[\d.]+/g)?.map(Number) ?? [];
      return x < 295 && y > 205;
    });
    expect(among.length).toBeGreaterThan(5);
    expect(Math.max(...among.map((star) => star.opacity))).toBeLessThan(0.2);
  });
});
