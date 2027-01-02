import type { Skia as SkiaApi } from "@shopify/react-native-skia";
import { beforeAll, expect, it } from "vitest";
import { lookOf, themeFor } from "../../../../ui/tokens";
import { atRest } from "../world/atRest";
import { drawGround } from "../world/drawGround";
import { road, TODAY } from "../world/fixtures";
import { worldInk } from "../world/ink";
import { layNames, type NameList } from "../world/names";
import { worldPaints } from "../world/paints";
import { roadArt } from "../world/recordRoad";
import { namesShot, shotOf, type Frame } from "../world/shots";
import { skiaInNode } from "../world/skiaInNode";
import type { SentFrame } from "./messages";
import { painterOf } from "./painter";

const PAGE: Frame = { width: 900, height: 600, top: 24, bottom: 20, names: 210, large: false, wide: true };
const LIGHT = { width: 900, height: 600, ms: Date.UTC(2026, 10, 11, 9), month: 11, minute: 600 };
const COLUMN = 90;
let api: typeof SkiaApi;
beforeAll(async () => {
  api = await skiaInNode();
});

const fonts = (_face: string, size: number) => api.Font(undefined, size);
const pixels = (draw: (canvas: ReturnType<ReturnType<typeof surface>["getCanvas"]>) => void) => {
  const on = surface();
  draw(on.getCanvas());
  on.flush();
  return Buffer.from(on.makeImageSnapshot().readPixels() as Uint8Array);
};
const surface = () => api.Surface.Make(PAGE.width, PAGE.height)!;

it("draws what the page sends exactly as the phones draw it", () => {
  const flags = [{ date: TODAY, kind: "deadline" as const, minute: 900 }];
  const before = road({ flags });
  const now = road({ flags, sample: "said", timetable: null });
  const how = { from: before, when: { kind: "answer" } as const, lettered: Number.POSITIVE_INFINITY };
  const wide = (text: string) => text.length * 12;
  const measure = { large: wide, small: wide, fine: wide, degree: wide, meta: wide };
  const list: NameList = layNames(
    [{ key: "a", kind: "name", name: "Beispielkunde", degree: "B.Sc.", meta: null }],
    ...([measure, 3, null] as const),
  );
  const { cam } = shotOf("start", PAGE, { today: 2, lane: 0, words: 300 });

  const ink = worldInk(themeFor(lookOf("dark", "app")));
  const paints = worldPaints(api, ink, fonts, { ...LIGHT, density: 1 });
  const art = roadArt(api, now, { ink, fonts, paints }, COLUMN, how);
  const painter = painterOf(api, fonts, 1);
  painter.look(structuredClone({ ...LIGHT, colours: lookOf("dark", "app") }));
  painter.road(structuredClone({ kind: "road" as const, id: 7, road: now, column: COLUMN, how }));
  painter.list(8, structuredClone(list));

  const lane = { x: 0, fresh: true };
  const phone = (view: ReturnType<typeof atRest>) =>
    pixels((canvas) => drawGround(canvas, paints, { view, lanes: [{ ...lane, art }], sunk: 0, act: 0 }));
  const sent = ({ list: names, ...view }: ReturnType<typeof atRest>, id = 7): SentFrame =>
    structuredClone({ view, sunk: 0, act: 0, list: names && 8, lanes: [{ ...lane, road: id }] });
  const worker = (frame: SentFrame) => pixels((canvas) => painter.draw(canvas, frame));

  const turning = atRest(PAGE, cam, { boxes: 0.5 });
  expect(worker(sent(turning)).equals(phone(turning))).toBe(true);
  const named = atRest(PAGE, namesShot(PAGE, 0, 3), { names: 1, open: 0, list });
  expect(worker(sent(named)).equals(phone(named))).toBe(true);
  expect(worker(sent(named)).equals(worker(sent(turning)))).toBe(false);
  // A road it doesn't have yet is left out, and the town still stands there.
  expect(worker(sent(turning, 9)).some((value) => value > 0)).toBe(true);
});
