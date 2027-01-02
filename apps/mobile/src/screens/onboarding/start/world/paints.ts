import type { SkFont, SkImage, SkPaint, SkPathBuilder, SkRect, Skia as SkiaApi } from "@shopify/react-native-skia";
import { withAlpha } from "../../../../ui/tokens";
import { ROW_TYPE, type WorldFonts } from "./fonts";
import type { WorldInk } from "./ink";
import { sceneryOf, type Scenery, type SceneryAt } from "./scenery";
import type { SlabKind } from "./slabs";

/** The paints of a frame, made once and handed to every frame. */
export interface WorldPaints extends Scenery {
  /** Draws the shapes that are others in every frame. */
  pen: SkPathBuilder;
  key: Readonly<Record<SlabKind, Readonly<Record<"top" | "side" | "rim", SkPaint>>>>;
  onToday: SkPaint;
  number: SkPaint;
  name: SkPaint;
  faint: SkPaint;
  /** Today's date under the week's near edge. */
  here: SkPaint;
  word: SkPaint;
  shadow: SkPaint;
  /** A key's shadow as a picture whose middle stretches: how far it reaches over the key's edge, and the middle. */
  shade: { image: SkImage; edge: number; centre: SkRect };
  /** Today's light on the ground, a circle of one unit round the origin. */
  glow: SkPaint;
  /** The page's colour from opaque (0) to clear (1), a unit high. */
  haze: SkPaint;
  sky: SkPaint;
  /** A thin line round something, as the ⓘ after an unconfirmed hour has it. */
  ring: SkPaint;
  numberFont: SkFont;
  nameFont: SkFont;
  wordFont: SkFont;
  dayFont: SkFont;
  /** The programmes' names, by what a line of theirs is. */
  row: Readonly<Record<keyof typeof ROW_TYPE, SkFont>>;
}

const SHADE = { edge: 14, round: 10, blur: 5 };

/** Drawn once, twice as fine as it is used. */
function shadeOf(api: typeof SkiaApi, colour: string): WorldPaints["shade"] {
  const { edge, round, blur } = SHADE;
  const size = 2 * (edge + round) + 4;
  const surface = api.Surface.Make(size, size);
  if (!surface) throw new Error("no surface for a shadow");
  const paint = api.Paint();
  paint.setAntiAlias(true);
  paint.setColor(api.Color(colour));
  paint.setMaskFilter(api.MaskFilter.MakeBlur(0, blur, true));
  surface
    .getCanvas()
    .drawRRect(
      { rect: { x: edge, y: edge, width: size - 2 * edge, height: size - 2 * edge }, rx: round, ry: round },
      paint,
    );
  surface.flush();
  const middle = edge + round;
  return { image: surface.makeImageSnapshot(), edge, centre: api.XYWHRect(middle, middle, 4, 4) };
}

export function worldPaints(api: typeof SkiaApi, ink: WorldInk, fonts: WorldFonts, at: SceneryAt): WorldPaints {
  const fill = (colour: string): SkPaint => {
    const paint = api.Paint();
    paint.setAntiAlias(true);
    paint.setColor(api.Color(colour));
    return paint;
  };
  const key = (of: WorldInk["key"]["plain"]) => ({ top: fill(of.top), side: fill(of.side), rim: fill(of.rim) });
  const haze = fill(ink.sky);
  // Falls away softly at both ends, so neither its beginning nor its end shows as a line.
  const stops = [1, 0.96, 0.82, 0.58, 0.33, 0.14, 0.04, 0];
  haze.setShader(
    api.Shader.MakeLinearGradient(
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      stops.map((alpha) => api.Color(withAlpha(ink.sky, alpha))),
      stops.map((_, i) => i / (stops.length - 1)),
      0,
    ),
  );
  const ring = fill(ink.name);
  ring.setStyle(1);
  ring.setStrokeWidth(1.5);
  const glow = fill(ink.sky);
  const falls = [0.5, 0.34, 0.16, 0.05, 0];
  glow.setShader(
    api.Shader.MakeRadialGradient(
      { x: 0, y: 0 },
      1,
      falls.map((alpha) => api.Color(withAlpha(ink.glow, alpha))),
      falls.map((_, i) => i / (falls.length - 1)),
      0,
    ),
  );
  const row = (line: keyof typeof ROW_TYPE) => fonts(ROW_TYPE[line].face, ROW_TYPE[line].size);
  return {
    ...sceneryOf(api, { night: ink.night, page: ink.sky }, at),
    pen: api.PathBuilder.Make(),
    key: { plain: key(ink.key.plain), exam: key(ink.key.exam), today: key(ink.key.today) },
    onToday: fill(ink.onToday),
    number: fill(ink.number),
    name: fill(ink.name),
    faint: fill(ink.name),
    here: fill(ink.key.today.top),
    word: fill(ink.word),
    shadow: fill(ink.sky),
    shade: shadeOf(api, ink.shadow),
    glow,
    haze,
    sky: fill(ink.sky),
    ring,
    numberFont: fonts("display", 50),
    nameFont: fonts("bold", 19),
    wordFont: fonts("display", 58),
    dayFont: fonts("bold", 19),
    row: {
      ...{ large: row("large"), small: row("small"), fine: row("fine") },
      ...{ degree: row("degree"), meta: row("meta"), label: row("label") },
    },
  };
}
