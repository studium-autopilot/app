import type { SkFont, SkPaint } from "@shopify/react-native-skia";
import { ICON, ROAD, SHRINK } from "../../../../ui/tokens";
import type { Face, Plate, Skin } from "./art";
import { PER_UNIT } from "./camera";
import type { WorldFonts } from "./fonts";
import type { WorldInk } from "./ink";
import { record, type Api, type Canvas } from "./record";
import type { RoadBox } from "./roadModel";
import { shapeOf } from "./sides";

type Look = { ink: WorldInk; fonts: WorldFonts; scale: number; words: boolean | "near" };

/** A tile made of these boxes: its side and its top, by day and by night, with words or without. */
export function faceOf(api: Api, boxes: readonly RoadBox[], look: Look): (height: number) => Face {
  const { ink, scale } = look;
  return (height) => {
    const plate = platesOf(api, scale, height);
    const skin = (lit: boolean): Skin => {
      const words = () =>
        record(api, (canvas, paint) => {
          for (const box of boxes) drawWords(api, canvas, paint, box, { ...look, height, lit });
        });
      return {
        plates: boxes.flatMap((box) => topOf(box, inkOf(ink, box, lit), plate)),
        plain: boxes.map((box) => plate(box, inkOf(ink, box, lit).top)),
        words: look.words === true ? words() : null,
        near: look.words === "near" ? words() : null,
      };
    };
    const only = boxes.length === 1 ? boxes[0] : undefined;
    return {
      sides: boxes.map((box) => plate(box, inkOf(ink, box, false).side)),
      day: skin(false),
      night: ink.night ? skin(true) : null,
      x: only ? (only.x + only.width / 2) * scale : 2.5 * PER_UNIT,
      y: only ? (only.y - height + only.height / 2) * scale : (-height / 2) * scale,
      half: ((only ? only.height : height) / 2) * scale,
    };
  };
}

const BOX_RADIUS = 5;

const inkOf = (ink: WorldInk, box: RoadBox, lit: boolean) => {
  const own = ink.box(box.look, box.colour, box.past);
  return lit ? { ...own, top: own.lit, lead: ROAD.light, room: ROAD.lightSoft } : own;
};

/** What a plate lacks of its box: at its left, and all round. */
interface Less {
  left?: number;
  round?: number;
  /** How round its left corners are, where that isn't what follows from `round`. */
  corner?: number;
}

const platesOf =
  (api: Api, scale: number, height: number) =>
  (box: RoadBox, colour: string, { left = 0, round = 0, corner }: Less = {}): Plate => {
    const paint = api.Paint();
    paint.setAntiAlias(true);
    paint.setColor(api.Color(colour));
    const right = Math.max(1, BOX_RADIUS - round);
    return {
      paint,
      shape: shapeOf({
        x: (box.x + left + round) * scale,
        y: (box.y - height + round) * scale,
        width: (box.width - left - 2 * round) * scale,
        height: (box.height - 2 * round) * scale,
        left: (corner ?? right) * scale,
        right: right * scale,
      }),
    };
  };

/** As Heute's boxes: a thin frame, the module's colour as a 3 pt edge down the left, and the top itself. Each lies on the one before it. */
function topOf(box: RoadBox, look: ReturnType<typeof inkOf>, plate: ReturnType<typeof platesOf>): Plate[] {
  const round = look.frame ? 1 : 0;
  return [
    ...(look.frame ? [plate(box, look.frame)] : []),
    ...(look.edge ? [plate(box, look.edge, { round })] : []),
    plate(box, look.top, look.edge ? { round, left: 3 - round, corner: 1.5 } : { round }),
  ];
}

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

function drawWords(
  api: Api,
  canvas: Canvas,
  paint: SkPaint,
  box: RoadBox,
  how: { ink: WorldInk; fonts: WorldFonts; scale: number; height: number; lit: boolean },
): void {
  const { ink, fonts, scale, height, lit } = how;
  const look = inkOf(ink, box, lit);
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
