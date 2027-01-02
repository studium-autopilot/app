import type { RoadArt, Slabs, WeekArt } from "./art";
import { PER_UNIT } from "./camera";
import { faceOf } from "./faces";
import type { WorldFonts } from "./fonts";
import type { WorldInk } from "./ink";
import { momentOf, type When } from "./moments";
import type { WorldPaints } from "./paints";
import { record, type Api } from "./record";
import type { Road } from "./roadModel";
import { DAY_DEPTH, drawDate, drawKeyShadow, keyShape } from "./slabs";
import { blocksOf } from "./tiles";

const READABLE = 0.7;

/** How a road is laid. */
export interface RoadHow {
  /** Only its places, without a date or a word. */
  bare?: boolean;
  /** The road it turns over from. */
  from?: Road | null;
  when?: When;
  /** Up to this week tiles have words. */
  lettered?: number;
}

/** Everything of the ground that doesn't change from frame to frame, recorded once. */
export function roadArt(
  api: Api,
  road: Road,
  look: { ink: WorldInk; fonts: WorldFonts; paints: WorldPaints },
  column: number,
  { bare = false, from = null, when = { kind: "sweep" }, lettered = 4 }: RoadHow = {},
): RoadArt {
  const { ink, fonts, paints } = look;
  const scale = PER_UNIT / column;
  const height = road.depth * column;
  return {
    road,
    key: road.key,
    depth: road.depth,
    boxed: road.boxed,
    dated: road.dated && !bare,
    readable: column * READABLE,
    weeks: road.weeks.map((week): WeekArt => {
      const days = week.days.map((day) => ({
        x: day.column * PER_UNIT,
        today: day.today && !bare,
        number: bare ? "" : day.number,
        name: bare ? "" : day.today ? "Heute" : day.name,
      }));
      const row = { index: week.index, kind: week.kind, days };
      const slabs = (units: number, closed: boolean): Slabs => {
        const deep = units * PER_UNIT;
        return {
          shadow: record(api, (canvas) => {
            for (const day of days) drawKeyShadow(canvas, paints, day.x / PER_UNIT, deep, 0);
          }),
          keys: days.map((day) => keyShape(day.x / PER_UNIT, deep)),
          dates:
            closed && days.some((day) => day.number)
              ? record(api, (canvas) => {
                  for (const day of days) drawDate(canvas, row, day, paints, 1);
                })
              : null,
        };
      };
      return {
        ...row,
        word: bare ? null : week.word,
        slabs: { closed: slabs(DAY_DEPTH, true), open: slabs(road.depth, false) },
        blocks: blocksOf(
          week,
          from?.weeks.find((one) => one.index === week.index)?.boxes ?? null,
          momentOf(when),
          (boxes, words, tall) => faceOf(api, boxes, { ink, fonts, scale, words })(tall),
          { height, was: from ? from.depth * column : height, column, lettered },
        ),
        flags: week.flags,
      };
    }),
  };
}
