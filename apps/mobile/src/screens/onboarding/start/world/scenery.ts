import type { SkImage, SkPaint, SkRect, Skia as SkiaApi } from "@shopify/react-native-skia";
import { mix, RIVER, withAlpha } from "../../../../ui/tokens";
import { lightAt } from "../../../today/scene/light";
import { sunAt } from "../../../today/scene/sun";
import type { Brush } from "./brush";
import { drawHeavens, drawTown } from "./town";

/** What stands at the roadside on a day that has one. */
export type FlagKind = "deadline" | "exam";

/** A picture painted once: a road of keys moves before it, so it costs a frame no more than one key does. */
export interface Painted {
  image: SkImage;
  whole: SkRect;
}

export interface Scenery {
  town: {
    /** How far up from the horizon the sky's colours reach. */
    sky: number;
    /** The clouds or the stars, and the town; `over` is how far they reach past the screen on both sides. */
    above: Painted & { height: number; over: number };
    /** `foot`: how much of it lies under the horizon, the river before the town. */
    front: Painted & { height: number; over: number; foot: number };
  };
  /** The sky's own colours, a unit high: clear at the horizon, where the page's colour is the mist. */
  heavens: SkPaint;
  flags: Readonly<Record<FlagKind, Painted>>;
  /** For pictures. */
  flat: SkPaint;
}

export interface SceneryAt {
  width: number;
  height: number;
  /** Pixels a point, as many as the town is painted with. */
  density: number;
  /** The moment, for the sun's height, the month's trees and the church clock. */
  ms: number;
  month: number;
  minute: number;
}

type Api = typeof SkiaApi;

/** Past the edges, so that looking round doesn't end the town. */
const OVER = 46;

function painted(api: Api, width: number, height: number, density: number, draw: (brush: Brush) => void): Painted {
  const w = Math.ceil(width * density);
  const h = Math.ceil(height * density);
  const surface = api.Surface.Make(w, h);
  if (!surface) throw new Error("no surface for the scenery");
  const canvas = surface.getCanvas();
  canvas.scale(density, density);
  const paint = api.Paint();
  paint.setAntiAlias(true);
  const path = (said: string, colour: string, opacity: number) => {
    const shape = said ? api.Path.MakeFromSVGString(said) : null;
    if (!shape) return;
    paint.setColor(api.Color(opacity < 1 ? withAlpha(colour, opacity) : colour));
    canvas.drawPath(shape, paint);
  };
  draw({
    fill: (said, colour, opacity = 1) => {
      paint.setStyle(0);
      path(said, colour, opacity);
    },
    line: (said, colour, thick, opacity = 1) => {
      paint.setStyle(1);
      paint.setStrokeWidth(thick);
      paint.setStrokeCap(1);
      path(said, colour, opacity);
    },
  });
  surface.flush();
  return { image: surface.makeImageSnapshot(), whole: api.XYWHRect(0, 0, w, h) };
}

/** The town and under it the Neckar with the town upside down in it, which ends in the mist. */
function withRiver(
  api: Api,
  size: { width: number; high: number; river: number; density: number },
  [top, low]: readonly [string, string],
  draw: (brush: Brush) => void,
): Painted {
  const { width, high, river, density } = size;
  const town = painted(api, width, high, density, draw);
  const w = Math.ceil(width * density);
  const h = Math.ceil((high + river) * density);
  const surface = api.Surface.Make(w, h);
  if (!surface) throw new Error("no surface for the river");
  const canvas = surface.getCanvas();
  const paint = api.Paint();
  const { width: tw, height: th } = town.whole;
  canvas.drawImageRect(town.image, town.whole, { x: 0, y: 0, width: tw, height: th }, paint);
  const water = api.Paint();
  const run = [0, 0.35, 0.7, 1];
  water.setShader(
    api.Shader.MakeLinearGradient(
      { x: 0, y: th },
      { x: 0, y: h },
      [
        withAlpha(top, 0.95),
        withAlpha(mix(low, top, 0.18), 0.85),
        withAlpha(mix(low, top, 0.3), 0.4),
        withAlpha(top, 0),
      ].map((colour) => api.Color(colour)),
      run,
      0,
    ),
  );
  canvas.drawRect({ x: 0, y: th, width: tw, height: h - th }, water);
  // Its picture in the water, paler and flatter than itself.
  canvas.save();
  canvas.clipRect({ x: 0, y: th, width: tw, height: (h - th) * 0.72 }, 1, true);
  canvas.translate(0, th);
  canvas.scale(1, -0.5);
  canvas.translate(0, -th);
  paint.setAlphaf(0.26);
  canvas.drawImageRect(town.image, town.whole, { x: 0, y: 0, width: tw, height: th }, paint);
  canvas.restore();
  surface.flush();
  return { image: surface.makeImageSnapshot(), whole: api.XYWHRect(0, 0, w, h) };
}

/** A pole and its cloth, 0.62 as wide as high: a pennant for a deadline, a banner with a swallowtail for an exam. */
const flagOf = (api: Api, kind: FlagKind, night: boolean) =>
  painted(api, 62, 100, 2, (brush) => {
    brush.line("M7 98V6", night ? RIVER.ironNight : RIVER.iron, 5);
    const cloth = kind === "exam" ? "M8 6H58L47 23L58 40H8Z" : "M8 6L58 22.5L8 39Z";
    brush.line(cloth, RIVER.flagEdge, 5);
    brush.fill(cloth, RIVER[kind]);
  });

/** Under the light of the hour as far as the page's own colours carry it: a dark page keeps a night sky, a light one the day's. */
function lightOf(night: boolean, ms: number) {
  const sun = sunAt(ms);
  return lightAt({ ...sun, altitude: night ? -14 : Math.max(5, sun.altitude) });
}

/** How large the town is drawn on this screen, and how high it then stands. */
const townSize = ({ width, height }: { width: number; height: number }) =>
  (width >= 700 ? 1.75 : 1.18) * Math.min(1, height / 760);
export const townHigh = (screen: { width: number; height: number }): number => 92 * townSize(screen);

export function sceneryOf(api: Api, look: { night: boolean; page: string }, at: SceneryAt): Scenery {
  const { width, height, density } = at;
  const light = lightOf(look.night, at.ms);
  const s = townSize(at);
  const sky = height * 0.62;
  const wide = width + 2 * OVER;
  const high = Math.ceil(92 * s);
  const river = Math.ceil(30 * s);
  const heavens = api.Paint();
  const stops = [
    withAlpha(look.page, 0),
    withAlpha(mix(light.low, look.page, 0.45), 0.55),
    withAlpha(light.low, look.night ? 0.8 : 0.9),
    mix(light.top, light.low, 0.5),
    light.top,
  ];
  heavens.setShader(
    api.Shader.MakeLinearGradient(
      { x: 0, y: 1 },
      { x: 0, y: 0 },
      stops.map((colour) => api.Color(colour)),
      look.night ? [0, 0.02, 0.12, 0.5, 1] : [0, 0.06, 0.2, 0.55, 1],
      0,
    ),
  );
  const flat = api.Paint();
  flat.setAntiAlias(true);
  return {
    town: {
      sky,
      above: {
        // Clouds are soft; a star is so small that it has to be painted as sharp as the screen is.
        ...painted(api, wide, sky, look.night ? density : Math.min(2, density), (brush) =>
          drawHeavens(brush, wide, sky, s, light, { x: OVER + (width >= 700 ? 560 : width * 0.8), y: sky * 0.4 }),
        ),
        ...{ height: sky, over: OVER },
      },
      front: {
        ...withRiver(api, { width: wide, high, river, density }, [light.waterTop, light.waterLow], (brush) =>
          drawTown(brush, { width: wide, over: OVER, base: high, s }, light, { month: at.month, minute: at.minute }),
        ),
        ...{ height: high + river, over: OVER, foot: river },
      },
    },
    heavens,
    flags: { deadline: flagOf(api, "deadline", look.night), exam: flagOf(api, "exam", look.night) },
    flat,
  };
}
