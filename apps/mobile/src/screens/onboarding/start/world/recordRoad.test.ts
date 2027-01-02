import type { Skia } from "@shopify/react-native-skia";
import { expect, it } from "vitest";
import type { When } from "./art";
import type { WorldFonts } from "./fonts";
import type { WorldInk } from "./ink";
import type { WorldPaints } from "./paints";
import { roadArt } from "./recordRoad";
import { NEVER, STANDS, unturned, type Road, type RoadBox } from "./roadModel";

/** Skia and what it draws with: nothing here looks at the pictures. */
const anything: unknown = new Proxy(() => anything, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === "reduce" ? () => 0 : anything),
  apply: () => anything,
});
const COLUMN = 65;
const NEWS: When = (_box, _week, change) => (change === "news" ? 3 : 0.5);

function box(look: RoadBox["look"], text: string): RoadBox {
  const line = { text, x: 5, y: 12, room: 50, size: 12, bold: true, tone: "text", struck: false, marked: false };
  return {
    of: "makro 2026-11-18",
    x: 130,
    y: 80,
    width: 65,
    height: 76,
    look,
    colour: 2,
    lines: [line],
    bars: [],
  } as RoadBox;
}

function road(key: string, boxes: RoadBox[]): Road {
  const week = { index: 0, kind: "lecture", days: [], word: null, boxes, flags: [] };
  return { key, weeks: [week], depth: 6, boxed: true, dated: true } as unknown as Road;
}

function tiles(now: Road, from: Road | null) {
  const look = { ink: anything as WorldInk, fonts: anything as WorldFonts, paints: anything as WorldPaints };
  return roadArt(anything as typeof Skia, now, look, COLUMN, { from, when: NEWS }).weeks[0]?.blocks ?? [];
}

const usual = box("lecture", "Makro II");
const off: RoadBox = { ...box("change", "Fällt aus"), planned: usual };

it("turns a lecture that is off over from how it was planned", () => {
  const [tile, ...others] = tiles(road("heute", [off]), road("published", [usual]));
  expect(others).toEqual([]);
  expect(tile).toMatchObject({ comes: STANDS, turns: 3 });
  expect(tile?.second).not.toBeNull();
});

it("leaves it as it is when the week is laid once more, because something else came late", () => {
  const [tile, ...others] = tiles(road("heute, later", [off]), road("heute", [off]));
  expect(others).toEqual([]);
  expect(tile).toMatchObject({ comes: STANDS, turns: NEVER, second: null });
});

it("turns it over once when the news of something else comes before anything has turned", () => {
  const [tile] = tiles(road("heute, more", [off]), unturned(road("heute", [off])));
  expect(tile).toMatchObject({ comes: STANDS, turns: 3 });
});
