import type { SkCanvas } from "@shopify/react-native-skia";
import type { WeekArt } from "./art";
import { PER_UNIT } from "./camera";
import type { WorldPaints } from "./paints";
import {
  drawSide,
  drawTop,
  farAt,
  FARTHEST,
  outlineOf,
  shapeOf,
  type Corners,
  type Far,
  type Outline,
  type Shape,
} from "./sides";
import type { WorldView } from "./view";

/** A day's key in the bare calendar is this deep. */
export const DAY_DEPTH = 1.42;

const INSET = 2.6;
const ROUND = 10;
/** The light comes from the upper left: a key's shadow lies to the right of it and before it. */
const SHADOW = { x: 2.5, y: 7 };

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

/** A key at rest: what its side is drawn with, its near edge, which catches the light and makes it a thing with a corner, and its top. */
export interface KeyShape {
  /** The day's column. */
  column: number;
  body: Shape;
  top: Shape;
}

/** The key's outline, and its top's, which leaves the edge free. */
function cornersOf(cut: Cut, top: boolean): Corners {
  "worklet";
  const less = top ? 0.9 : 0;
  return {
    x: cut.x + cut.left + less,
    y: -cut.deep + less - (top ? 0.35 : 0),
    width: cut.width - cut.left - cut.right - 2 * less,
    height: cut.deep - 3 * less,
    left: Math.max(0, cut.roundLeft - less),
    right: Math.max(0, cut.roundRight - less),
  };
}

export const keyShape = (column: number, deep: number): KeyShape => {
  const cut = cutOf(column, deep, 0);
  return { column, body: shapeOf(cornersOf(cut, false)), top: shapeOf(cornersOf(cut, true)) };
};

/** One soft picture stretched to every key: a blur of its own for each would cost more than the whole ground. */
function drawShadow(canvas: SkCanvas, { shade, shadow }: WorldPaints, cut: Cut): void {
  "worklet";
  const { image, edge, centre } = shade;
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
    shadow,
  );
}

/** Where a key stands: between two heights, or as a top alone where `from` is null, or (`open`) without its top. */
interface Stands {
  x: number;
  y: number;
  from: number | null;
  to: number;
  open?: boolean;
}

/** A key's side and its top, its outlines given for how far off it is. */
function drawSolid(
  canvas: SkCanvas,
  paints: WorldPaints,
  kind: SlabKind,
  view: WorldView,
  { body, top }: { body: Outline; top: Outline },
  { x, y, from, to, open }: Stands,
  far: Far,
): void {
  "worklet";
  const { side, rim, top: over } = paints.key[kind];
  const { pen } = paints;
  if (from !== null) drawSide(canvas, pen, side, view, body, { x, y, z: from }, to);
  if (open) return;
  const lies = { x, y, z: to };
  // Far off the light on its edge is less than a pixel.
  if (far === FARTHEST) return drawTop(canvas, pen, over, view, body, lies);
  drawTop(canvas, pen, rim, view, body, lies);
  drawTop(canvas, pen, over, view, top, lies);
}

/** The keys of a week at rest: first every side, for seen from the middle one leans over its neighbour's top. */
export function drawKeys(
  canvas: SkCanvas,
  keys: readonly KeyShape[],
  kindOf: readonly SlabKind[],
  paints: WorldPaints,
  view: WorldView,
  at: { x: number; y: number; to: number },
): void {
  "worklet";
  const far = farAt(view.cam, at.y);
  for (const part of [
    { from: 0, open: true },
    { from: null, open: false },
  ])
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const outlines = key && { body: key.body[far], top: key.top[far] };
      if (outlines) drawSolid(canvas, paints, kindOf[i] ?? "plain", view, outlines, { ...at, ...part }, far);
    }
}

function drawCut(canvas: SkCanvas, paints: WorldPaints, kind: SlabKind, view: WorldView, cut: Cut, at: Stands): void {
  "worklet";
  const far = farAt(view.cam, at.y);
  const outlines = { body: outlineOf(cornersOf(cut, false), far), top: outlineOf(cornersOf(cut, true), far) };
  drawSolid(canvas, paints, kind, view, outlines, at, far);
}

/** One key while it moves: a day's column, or (`join` 1) the whole row as one. */
export function drawKey(
  canvas: SkCanvas,
  paints: WorldPaints,
  kind: SlabKind,
  view: WorldView,
  key: { column: number; deep: number; join: number } & Stands,
): void {
  "worklet";
  drawCut(canvas, paints, kind, view, cutOf(key.column, key.deep, key.join), key);
}

export function drawKeyShadow(canvas: SkCanvas, paints: WorldPaints, column: number, deep: number, join: number): void {
  "worklet";
  drawShadow(canvas, paints, cutOf(column, deep, join));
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

export function drawWide(
  canvas: SkCanvas,
  paints: WorldPaints,
  kind: SlabKind,
  view: WorldView,
  deep: number,
  at: Stands,
): void {
  "worklet";
  drawCut(canvas, paints, kind, view, wideCut(deep), at);
}

export function drawWideShadow(canvas: SkCanvas, paints: WorldPaints, deep: number): void {
  "worklet";
  drawShadow(canvas, paints, wideCut(deep));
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
