import type { SkCanvas, SkPaint } from "@shopify/react-native-skia";
import type { WeekArt } from "./art";
import { PER_UNIT } from "./camera";
import type { WorldPaints } from "./paints";
import { drawSide, outlineOf, type Side } from "./sides";
import type { WorldView } from "./view";

/** A day's key in the bare calendar is this deep. */
export const DAY_DEPTH = 1.42;

const INSET = 2.6;
const ROUND = 10;
/** The light comes from the upper left: a key's shadow lies to the right of it and before it. */
const SHADOW = { x: 2.5, y: 7 };

/** The parts of a key, from the ground up. */
export type SlabPart = "shadow" | "side" | "top";
export type SlabKind = "plain" | "exam" | "today";

/** Where a key lies in its row and how it is cut; `join` closes the gaps of a week's five days until they are one wide key. */
interface Cut {
  x: number;
  width: number;
  deep: number;
  left: number;
  right: number;
  roundLeft: number;
  roundRight: number;
}

function cutOf(column: number, deep: number, join: number): Cut {
  "worklet";
  const first = column === 0;
  const last = column === 4;
  const gap = INSET * (1 - join);
  const round = ROUND * (1 - join);
  return {
    x: column * PER_UNIT,
    width: PER_UNIT,
    deep,
    left: first ? INSET : gap,
    right: last ? INSET : gap,
    roundLeft: first ? ROUND : round,
    roundRight: last ? ROUND : round,
  };
}

function shape(canvas: SkCanvas, cut: Cut, paint: SkPaint, grow: number, dx: number, dy: number, near: number): void {
  "worklet";
  const l = { x: Math.max(0, cut.roundLeft + grow), y: Math.max(0, cut.roundLeft + grow) };
  const r = { x: Math.max(0, cut.roundRight + grow), y: Math.max(0, cut.roundRight + grow) };
  canvas.drawRRect(
    {
      rect: {
        x: cut.x + cut.left - grow + dx,
        y: -cut.deep - grow + dy,
        width: cut.width - cut.left - cut.right + 2 * grow,
        height: cut.deep + 2 * grow - near,
      },
      topLeft: l,
      bottomLeft: l,
      topRight: r,
      bottomRight: r,
    },
    paint,
  );
}

function drawPart(canvas: SkCanvas, paints: WorldPaints, kind: SlabKind, part: SlabPart, cut: Cut): void {
  "worklet";
  if (part === "shadow") {
    // One soft picture stretched to every key: a blur of its own for each would cost more than the whole ground.
    const { image, edge, centre } = paints.shade;
    canvas.drawImageNine(
      image,
      centre,
      {
        x: cut.x + cut.left - edge + SHADOW.x,
        y: -cut.deep - edge + SHADOW.y,
        width: cut.width - cut.left - cut.right + 2 * edge,
        height: cut.deep + 2 * edge,
      },
      1,
      paints.shadow,
    );
    return;
  }
  const { top, side, rim } = paints.key[kind];
  if (part === "side") {
    shape(canvas, cut, side, 0, 0, 0, 0);
    return;
  }
  // The near edge catches the light: that line makes it a thing with a corner.
  shape(canvas, cut, rim, 0, 0, 0, 0);
  shape(canvas, cut, top, -0.9, 0, -0.35, 0.9);
}

/** One key: a day's column, or (`join` 1) the whole row as one. */
export function drawKey(
  canvas: SkCanvas,
  paints: WorldPaints,
  kind: SlabKind,
  part: SlabPart,
  column: number,
  deep: number,
  join: number,
): void {
  "worklet";
  drawPart(canvas, paints, kind, part, cutOf(column, deep, join));
}

/** What a key stands on between two heights. */
type Stands = Omit<Side, "outline" | "grown">;

function drawCut(canvas: SkCanvas, paints: WorldPaints, kind: SlabKind, view: WorldView, cut: Cut, at: Stands): void {
  "worklet";
  const outline = outlineOf({
    x: cut.x + cut.left,
    y: -cut.deep,
    width: cut.width - cut.left - cut.right,
    height: cut.deep,
    left: cut.roundLeft,
    right: cut.roundRight,
  });
  drawSide(canvas, paints.pen, paints.key[kind].side, view, { ...at, outline });
}

/** One key's side, before its top is laid on it. */
export function drawKeySide(
  canvas: SkCanvas,
  paints: WorldPaints,
  kind: SlabKind,
  view: WorldView,
  key: { column: number; deep: number; join: number } & Stands,
): void {
  "worklet";
  drawCut(canvas, paints, kind, view, cutOf(key.column, key.deep, key.join), key);
}

const wideCut = (deep: number): Cut => {
  "worklet";
  return {
    x: 0,
    width: 5 * PER_UNIT,
    deep,
    left: INSET,
    right: INSET,
    roundLeft: ROUND,
    roundRight: ROUND,
  };
};

export function drawWideSide(canvas: SkCanvas, paints: WorldPaints, view: WorldView, deep: number, at: Stands): void {
  "worklet";
  drawCut(canvas, paints, "plain", view, wideCut(deep), at);
}

export function drawWide(canvas: SkCanvas, paints: WorldPaints, kind: SlabKind, part: SlabPart, deep: number): void {
  "worklet";
  drawPart(canvas, paints, kind, part, wideCut(deep));
}

type Row = Pick<WeekArt, "days" | "kind" | "index">;

export const kindOfDay = (week: Pick<WeekArt, "kind">, today: boolean, bare: boolean): SlabKind => {
  "worklet";
  return today && bare ? "today" : week.kind === "exam" ? "exam" : "plain";
};

/** A day's number and name on its key, as strong as `alpha`. */
export function drawDate(
  canvas: SkCanvas,
  week: Row,
  day: Row["days"][number],
  paints: WorldPaints,
  alpha: number,
): void {
  "worklet";
  if (!day.number || week.index > 8 || alpha < 0.02) return;
  const number = day.today ? paints.onToday : paints.number;
  const name = day.today ? paints.onToday : paints.name;
  number.setAlphaf(alpha);
  canvas.drawText(day.number, day.x + 12, -15, number, paints.numberFont);
  number.setAlphaf(1);
  if (week.index > 3) return;
  name.setAlphaf(alpha);
  canvas.drawText(day.name, day.x + 14, -70, name, paints.nameFont);
  name.setAlphaf(1);
}

/** One layer of a week's days, `deep` hundredths long; `bare` is the open calendar, where today is blue and days have numbers. */
export function drawSlabs(
  canvas: SkCanvas,
  week: Row,
  part: SlabPart,
  deep: number,
  bare: boolean,
  paints: WorldPaints,
): void {
  "worklet";
  for (const day of week.days)
    drawKey(canvas, paints, kindOfDay(week, day.today, bare), part, day.x / PER_UNIT, deep, 0);
  if (part !== "top" || !bare) return;
  for (const day of week.days) drawDate(canvas, week, day, paints, 1);
}
