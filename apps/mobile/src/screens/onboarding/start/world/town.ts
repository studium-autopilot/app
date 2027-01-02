import { RIVER } from "../../../../ui/tokens";
import { STONES } from "../../../today/church/stones";
import { churchShapes } from "../../../today/church/churchShapes";
import { castleHillShapes, castleShapes, castleTreeShapes } from "../../../today/front/castleShapes";
import { frontShapes } from "../../../today/front/frontShapes";
import { willowShapes } from "../../../today/front/willowShapes";
import { hillShapes } from "../../../today/hill/landShapes";
import { heightAt } from "../../../today/hill/trail";
import type { SceneFrame, Shape } from "../../../today/scene/drawing";
import type { Light } from "../../../today/scene/light";
import { box, cloudPath, dot, steady } from "../../../today/scene/pen";
import type { Brush, TownFrame } from "./brush";

/** From here on the picture is a wide window's, as Heute's is. */
const WIDE = 700;
/** The quay under the houses. */
const QUAY = 5;
/** Where the Österberg ends, in its own measure. */
const HILL = 189;

/**
 * Where Heute's castle, houses, church and hill stand on the horizon: as in its picture (`today/panorama/places.ts`), a little
 * larger, and with land on both sides for who looks round.
 */
function placesIn({ width, over, base, s }: TownFrame) {
  const seen = width - 2 * over;
  const wide = seen >= WIDE;
  const ground = base - QUAY * s;
  const at = (left: number, size: number, lift = 0): SceneFrame => ({
    ...{ width, height: ground, s: size * s, ground: ground - lift * s, left },
  });
  const up = wide ? 0.7 : 0.62;
  // The tower on its top stays clear of the edge also where the road's Monday is in the middle.
  const hill = at(width - over - (wide ? 205 : 200) * up * s, up);
  return {
    castle: wide ? at(over + seen * 0.055, 0.82, 35) : at(over + seen * 0.023, 0.81, 42),
    front: {
      ...at(over + seen * (wide ? 0.095 : 0.105), wide ? 0.97 : 0.885),
      width: hill.left + (wide ? 22 : 40) * hill.s,
    },
    church: wide ? at(over + seen * 0.425, 0.58, 13.4) : at(over + seen * 0.405, 0.545, 12.2),
    hill,
    willows: wide
      ? ([
          [-15, 26, 10.5],
          [73, 22, 9.5],
        ] as const)
      : ([[-12, 25, 9]] as const),
  };
}

function put(brush: Brush, shapes: readonly Shape[]): void {
  for (const { d, fill, stroke, width = 1, opacity } of shapes) {
    if (fill) brush.fill(d, fill, opacity);
    if (stroke) brush.line(d, stroke, width, opacity);
  }
}

/** The bunting hangs for who has passed everything: nobody has at their first start. */
const festive = ({ key }: Shape) => key === "string" || key.startsWith("bunting");

/** Tübingen as Heute shows it, with the whole Stiftskirche: what the student has of it is not known yet. */
export function drawTown(brush: Brush, frame: TownFrame, light: Light, at: { month: number; minute: number }): void {
  const { month, minute } = at;
  const { castle, front, church, hill, willows } = placesIn(frame);
  const { ground } = hill;
  const [schlossberg, oesterberg] = [castleHillShapes(castle, light, month), hillShapes(hill, light, month)];
  // Heute's picture ends with its card; here the land goes on past the screen, in its hills' colours.
  const on = (shapes: readonly Shape[], key: string, from: number, to: number, top: number) => {
    const fill = shapes.find((shape) => shape.key === key)?.fill;
    if (fill) brush.fill(box(from, top, to - from, ground - top), fill);
  };
  const end = hill.left + HILL * hill.s;
  on(schlossberg, "castleHill", 0, castle.left - 59 * castle.s, castle.ground + 16 * castle.s);
  on(oesterberg, "hill", end, frame.width, ground - (heightAt(HILL) + 3.5) * hill.s);
  on(oesterberg, "swell", end, frame.width, ground - 30 * hill.s);
  put(brush, schlossberg);
  put(brush, castleShapes(castle, light, month));
  put(brush, castleTreeShapes(castle, light, month));
  put(brush, oesterberg);
  put(
    brush,
    churchShapes(church, light, { laid: STONES.length, minute, month }).filter((shape) => !festive(shape)),
  );
  put(brush, frontShapes(front, light, month, church));
  willows.forEach((willow, i) => put(brush, willowShapes(front, light, month, `willow${i}`, willow)));
  brush.fill(box(0, ground, frame.width, QUAY * frame.s), light.paint(RIVER.quay, 0.08));
  brush.fill(box(0, ground, frame.width, 1.7 * frame.s), light.paint(RIVER.quayEdge, 0.05));
}

const STARS = 70;

/** What stands in the sky over the town: a few clouds by day, the stars at night. `height` is the sky's own. */
export function drawHeavens(
  brush: Brush,
  width: number,
  height: number,
  s: number,
  light: Light,
  /** Left of `x` and below `y` words stand in the sky: a bright star among them looks like a stray dot on a letter. */
  words: { x: number; y: number },
): void {
  if (light.night) {
    for (let i = 0; i < STARS; i++) {
      const [x, y] = [steady(i, 11) * width, steady(i, 12) * height * 0.8];
      const among = x < words.x && y > words.y;
      brush.fill(
        dot(x, y, (0.5 + steady(i, 13) * (among ? 0.2 : 0.7)) * s),
        RIVER.snow,
        among ? 0.16 : 0.3 + steady(i, 14) * 0.5,
      );
    }
    return;
  }
  const fill = light.paint(RIVER.cloud, light.dark ? 0.45 : 0.04);
  for (const [x, y, r, i] of [
    [0.13, 0.7, 30, 60],
    [0.86, 0.6, 24, 61],
    [0.6, 0.78, 20, 62],
  ] as const) {
    brush.fill(cloudPath(width * x, height * y, r * s, 5 * s, 11, i), fill, 0.75);
    brush.fill(cloudPath(width * x + 8 * s, height * y - 4.4 * s, r * 0.46 * s, 5 * s, 8, i + 10), fill, 0.75);
  }
}
