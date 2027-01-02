import type { SkCanvas } from "@shopify/react-native-skia";
import type { RoadArt, WeekArt } from "./art";
import { drawBlocks } from "./blocks";
import { depthOf, PER_UNIT, project } from "./camera";
import { drawLoose } from "./keys";
import { placeOf, ROW_DEEP, ROW_PITCH, type NameList, type NameRow } from "./names";
import type { WorldPaints } from "./paints";
import { DAY_DEPTH, drawKey, drawWide } from "./slabs";
import { DAY_HEIGHT, layersOf, plane, ramp, ROW_HEIGHT, weekStart, type WorldView } from "./view";

/** The words on a programme's key. */
function drawWords(canvas: SkCanvas, row: NameRow, paints: WorldPaints, alpha: number, blue: boolean): void {
  "worklet";
  for (const line of row.lines) {
    // The way out under the last programme is said more quietly than they are.
    const says = row.kind === "name" && (line.font === "name" || line.font === "small" || line.font === "fine");
    const paint = says ? paints.number : paints.faint;
    const used = blue ? paints.onToday : paint;
    used.setAlphaf(alpha);
    canvas.drawText(line.text, line.x, -line.y, used, paints.row[line.font]);
    used.setAlphaf(1);
  }
}

/** One wide key. A row on its way out of the list sinks to the ground and is gone there. */
function drawRow(
  canvas: SkCanvas,
  row: NameRow,
  paints: WorldPaints,
  view: WorldView,
  at: { x: number; y: number; there: number; words: number },
): void {
  "worklet";
  const { x, y, there } = at;
  const deep = ROW_DEEP * PER_UNIT;
  if (row.kind === "label") {
    plane(canvas, view, 0, x, y);
    drawWords(canvas, row, paints, there * at.words, false);
    canvas.restore();
    return;
  }
  const { press, down } = view;
  const held = press && press.on === "row" && press.at === row.rank ? down : 0;
  const lift = ROW_HEIGHT * there * (1 - 0.78 * held);
  const key = paints.key.plain;
  const layers = there > 0.5 ? layersOf(view.cam, x, y, lift) : 1;
  if (there > 0.6) {
    plane(canvas, view, 0, x, y);
    drawWide(canvas, paints, "plain", "shadow", deep);
    canvas.restore();
  }
  key.side.setAlphaf(there);
  for (let layer = 0; layer < layers; layer++) {
    plane(canvas, view, (lift * layer) / layers, x, y);
    drawWide(canvas, paints, "plain", "side", deep);
    canvas.restore();
  }
  key.side.setAlphaf(1);
  plane(canvas, view, lift, x, y);
  key.top.setAlphaf(there);
  key.rim.setAlphaf(there);
  drawWide(canvas, paints, "plain", "top", deep);
  key.top.setAlphaf(1);
  key.rim.setAlphaf(1);
  const blue = view.lit > 0.01 && row.rank === view.chosen;
  if (blue) {
    const { today } = paints.key;
    today.top.setAlphaf(view.lit);
    today.rim.setAlphaf(view.lit);
    drawWide(canvas, paints, "today", "top", deep);
    today.top.setAlphaf(1);
    today.rim.setAlphaf(1);
  }
  if (view.list?.taken !== row.key) drawWords(canvas, row, paints, there * at.words, false);
  canvas.restore();
}

/** The programmes, once the keys are theirs. */
export function drawNames(canvas: SkCanvas, list: NameList, paints: WorldPaints, view: WorldView): void {
  "worklet";
  for (const row of list.rows) {
    const { y, there } = placeOf(row, view.moved);
    if (there < 0.02) continue;
    if (depthOf(view.cam, y) < 0.7) continue;
    const near = project(view.cam, 0, y, 0).y;
    if (near < view.under - 40) continue;
    if (project(view.cam, 0, y + ROW_DEEP, 0).y > view.height + 20) continue;
    drawRow(canvas, row, paints, view, { x: list.x, y, there, words: view.hush });
  }
}

/** The chosen key's blue while it parts into the days of this week. */
function drawTint(
  canvas: SkCanvas,
  week: WeekArt,
  paints: WorldPaints,
  view: WorldView,
  at: { x: number; y: number; deep: number; lift: number; join: number },
): void {
  "worklet";
  const { today } = paints.key;
  today.top.setAlphaf(view.lit);
  today.rim.setAlphaf(view.lit);
  plane(canvas, view, at.lift, at.x, at.y);
  for (const day of week.days) drawKey(canvas, paints, "today", "top", day.x / PER_UNIT, at.deep, at.join);
  canvas.restore();
  today.top.setAlphaf(1);
  today.rim.setAlphaf(1);
}

/** On the way between the two: every week's five days come together into the key of a programme, or a key parts into them. */
export function drawJoining(
  canvas: SkCanvas,
  road: RoadArt,
  list: NameList,
  paints: WorldPaints,
  view: WorldView,
  x: number,
): void {
  "worklet";
  const m = view.names;
  const first = road.weeks[0]?.index ?? 0;
  const byRank: (NameRow | undefined)[] = [];
  for (const row of list.rows) if (row.rank >= 0) byRank[row.rank] = row;
  const join = ramp(m, 0.12, 0.72);
  // Off the keys before the chosen name sets off across them.
  const words = ramp(m, 0.74, 0.98) * view.hush;
  for (let index = 20; index >= -14; index--) {
    const week = road.weeks[index - first];
    const row = byRank[list.anchor - index];
    const weekY = weekStart(index, view.open, road.depth);
    const place = row ? placeOf(row, view.moved) : { y: index * ROW_PITCH, there: 0 };
    const y = weekY + (place.y - weekY) * m;
    if (depthOf(view.cam, y) < 0.7) continue;
    const near = project(view.cam, 0, y, 0);
    if (near.y > view.height + 900) continue;
    const weekDeep = DAY_DEPTH * (1 - view.open) + road.depth * view.open;
    const deep = weekDeep + (ROW_DEEP - weekDeep) * m;
    if (row && join > 0.985) {
      drawRow(canvas, row, paints, view, { x, y, there: place.there, words });
      continue;
    }
    if (week && week.days.length > 0) {
      const there = row ? 1 : 1 - ramp(m, 0, 0.3);
      if (there < 0.02) continue;
      const rest = DAY_HEIGHT * (1 - view.open * 0.7);
      const lift = rest + (ROW_HEIGHT - rest) * m;
      drawLoose(canvas, week, paints, view, {
        x,
        y,
        deep: deep * PER_UNIT,
        lift,
        join,
        alpha: 1 - ramp(m, 0, 0.3),
        full: row ? ramp(m, 0.15, 0.6) : 0,
        there,
      });
      // What stands on the days goes down before they join, and comes up once they have parted.
      if (m < 0.3 && view.open > 0.02 && view.boxes > 0)
        drawBlocks(canvas, week, paints, { ...view, sunk: ramp(m, 0.05, 0.3) }, x, y, false);
      if (row && view.lit > 0.01 && row.rank === view.chosen)
        drawTint(canvas, week, paints, view, { x, y, deep: deep * PER_UNIT, lift, join });
    } else if (row) drawRow(canvas, row, paints, view, { x, y, there: ramp(m, 0.3, 0.8), words });
  }
  for (const row of list.rows) {
    if (row.rank >= 0 || row.kind !== "label") continue;
    const { y, there } = placeOf(row, view.moved);
    drawRow(canvas, row, paints, view, { x, y, there, words: ramp(m, 0.93, 1) * view.hush });
  }
}
