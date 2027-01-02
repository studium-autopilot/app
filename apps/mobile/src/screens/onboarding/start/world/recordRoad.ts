import type { RoadArt, WeekArt, When } from "./art";
import { PER_UNIT } from "./camera";
import { faceOf } from "./faces";
import type { WorldFonts } from "./fonts";
import type { WorldInk } from "./ink";
import type { WorldPaints } from "./paints";
import { record, type Api } from "./record";
import type { Road } from "./roadModel";
import { DAY_DEPTH, drawSlabs, type SlabPart } from "./slabs";
import { blocksOf } from "./tiles";

const READABLE = 0.7;

/** Everything of the ground that doesn't change from frame to frame, recorded once. */
export function roadArt(
  api: Api,
  road: Road,
  look: { ink: WorldInk; fonts: WorldFonts; paints: WorldPaints },
  column: number,
  {
    bare = false,
    from = null,
    when = SWEEP,
    lettered = 4,
  }: {
    bare?: boolean;
    from?: Road | null;
    when?: When;
    /** Up to this week tiles have words. */ lettered?: number;
  } = {},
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
      const recorded = (deep: number, closed: boolean) => {
        const part = (name: SlabPart) =>
          record(api, (canvas) => drawSlabs(canvas, row, name, deep * PER_UNIT, closed, paints));
        return { shadow: part("shadow"), side: part("side"), top: part("top") };
      };
      return {
        ...row,
        word: bare ? null : week.word,
        slabs: { closed: recorded(DAY_DEPTH, true), open: recorded(road.depth, false) },
        blocks: blocksOf(
          week,
          from?.weeks.find((one) => one.index === week.index)?.boxes ?? null,
          when,
          (boxes, words, tall) => faceOf(api, boxes, { ink, fonts, scale, words })(tall),
          { height, was: from ? from.depth * column : height, column, lettered },
        ),
        flags: week.flags,
      };
    }),
  };
}

/** From left to right over the week and from the student's feet to the horizon, a little uneven, as things are set down. */
const SWEEP: When = (box, week) => week * 0.07 + box.x / 1000 + ((box.y * 7) % 10) / 120;
