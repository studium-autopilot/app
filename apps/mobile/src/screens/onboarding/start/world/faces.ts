import type { SkFont, SkPaint } from "@shopify/react-native-skia";
import { SHRINK } from "../../../../ui/text";
import { ICON, ROAD } from "../../../../ui/tokens";
import type { Face } from "./art";
import { PER_UNIT } from "./camera";
import type { WorldFonts } from "./fonts";
import type { WorldInk } from "./ink";
import { record, type Api, type Canvas } from "./record";
import type { RoadBox } from "./roadModel";
import { outlineOf } from "./sides";

/** A tile made of these boxes: its side and its top, by day and by night, with words or without. */
export function faceOf(
  api: Api,
  boxes: readonly RoadBox[],
  look: { ink: WorldInk; fonts: WorldFonts; scale: number; words: boolean | "near" },
): (height: number) => Face {
  const { ink, scale } = look;
  return (height) => {
    const tops = (lit: boolean, words: boolean) =>
      record(api, (canvas, paint) => {
        for (const box of boxes) drawTop(api, canvas, paint, box, { ...look, height, lit, words });
      });
    const always = look.words === true;
    const only = boxes.length === 1 ? boxes[0] : undefined;
    return {
      side: record(api, (canvas, paint) => {
        for (const box of boxes) {
          paint.setColor(api.Color(ink.box(box.look, box.colour, box.past).side));
          canvas.drawRRect(rounded(box, scale, height, 0), paint);
        }
      }),
      solid: boxes.map((box) => {
        const { rect, rx } = rounded(box, scale, height, 0);
        const paint = api.Paint();
        paint.setAntiAlias(true);
        paint.setColor(api.Color(ink.box(box.look, box.colour, box.past).side));
        return { outline: outlineOf({ ...rect, left: rx, right: rx }), paint };
      }),
      top: tops(false, always),
      lit: ink.night ? tops(true, always) : null,
      near: look.words === "near" ? { top: tops(false, true), lit: ink.night ? tops(true, true) : null } : null,
      x: only ? (only.x + only.width / 2) * scale : 2.5 * PER_UNIT,
      y: only ? (only.y - height + only.height / 2) * scale : (-height / 2) * scale,
      half: ((only ? only.height : height) / 2) * scale,
    };
  };
}

const BOX_RADIUS = 5;
/** As large as Heute sets the ⓘ after what no official source confirms. */
const MARK = ICON.inline;

/** That sign: the face of the ground has none. */
function drawMark(api: Api, canvas: Canvas, paint: SkPaint, at: { x: number; y: number; scale: number }): void {
  const { x, y, scale } = at;
  const ring = api.Paint();
  ring.setAntiAlias(true);
  ring.setStyle(1);
  ring.setStrokeWidth(0.95 * scale);
  ring.setColor(paint.getColor());
  canvas.drawCircle(x * scale, y * scale, 4.7 * scale, ring);
  canvas.drawCircle(x * scale, (y - 2.1) * scale, 0.75 * scale, paint);
  canvas.drawRect(api.XYWHRect((x - 0.5) * scale, (y - 0.7) * scale, scale, 3.3 * scale), paint);
}

function wide(font: SkFont, text: string): number {
  return font.getGlyphWidths(font.getGlyphIDs(text)).reduce((sum, one) => sum + one, 0);
}

function rounded(box: Pick<RoadBox, "x" | "y" | "width" | "height">, scale: number, height: number, inset: number) {
  const r = Math.max(1, BOX_RADIUS - inset) * scale;
  return {
    rect: {
      x: (box.x + inset) * scale,
      y: (box.y - height + inset) * scale,
      width: (box.width - 2 * inset) * scale,
      height: (box.height - 2 * inset) * scale,
    },
    rx: r,
    ry: r,
  };
}

function drawTop(
  api: Api,
  canvas: Canvas,
  paint: SkPaint,
  box: RoadBox,
  how: { ink: WorldInk; fonts: WorldFonts; scale: number; height: number; words: boolean; lit: boolean },
): void {
  const { ink, fonts, scale, height, words, lit } = how;
  const own = ink.box(box.look, box.colour, box.past);
  const look = lit ? { ...own, top: own.lit, lead: ROAD.light, room: ROAD.lightSoft } : own;
  const whole = rounded(box, scale, height, 0);
  if (look.edge) {
    // As Heute's boxes: the module's colour as a 3 pt edge down the left. No clip: under a steep view one takes the whole box away.
    paint.setColor(api.Color(look.edge));
    canvas.drawRRect(whole, paint);
    paint.setColor(api.Color(look.top));
    const { x, y, width, height: tall } = whole.rect;
    const inner = { x: 1.5 * scale, y: 1.5 * scale };
    const outer = { x: whole.rx, y: whole.ry };
    canvas.drawRRect(
      {
        rect: { x: x + 3 * scale, y, width: width - 3 * scale, height: tall },
        topLeft: inner,
        bottomLeft: inner,
        topRight: outer,
        bottomRight: outer,
      },
      paint,
    );
  } else {
    paint.setColor(api.Color(look.top));
    canvas.drawRRect(whole, paint);
  }
  if (look.frame) {
    const line = api.Paint();
    line.setAntiAlias(true);
    line.setStyle(1);
    line.setStrokeWidth(scale);
    line.setColor(api.Color(look.frame));
    canvas.drawRRect(rounded(box, scale, height, 0.5), line);
  }
  if (!words) return;
  for (const line of box.lines) {
    const colour = {
      lead: look.lead,
      room: look.room,
      change: ink.change,
      text: box.past ? ink.name : ink.number,
      muted: ink.name,
    }[line.tone];
    paint.setColor(api.Color(lit && line.tone === "text" ? look.lead : colour));
    const face = line.bold ? "bold" : "regular";
    const room = line.room - (line.marked ? MARK + 2 : 0);
    const long = wide(fonts(face, line.size * scale), line.text) / scale;
    const fit = Math.max(SHRINK, Math.min(1, room / Math.max(1, long)));
    const x = box.x + line.x;
    const y = box.y - height + line.y;
    canvas.drawText(line.text, x * scale, y * scale, paint, fonts(face, line.size * scale * fit));
    if (line.struck) canvas.drawRect(api.XYWHRect(x * scale, (y - 4) * scale, long * fit * scale, scale), paint);
    if (line.marked)
      drawMark(api, canvas, paint, { x: x + Math.min(long * fit, room) + 2 + MARK / 2, y: y - 4.2, scale });
  }
}
