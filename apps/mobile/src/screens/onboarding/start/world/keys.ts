import type { SkCanvas } from "@shopify/react-native-skia";
import type { RoadArt, WeekArt } from "./art";
import { PER_UNIT, planeMatrix, project } from "./camera";
import type { WorldPaints } from "./paints";
import { DAY_DEPTH, drawDate, drawKey, drawWide, kindOfDay } from "./slabs";
import { DAY_HEIGHT, layersOf, NEAREST, plane, ramp, waveAt, type WorldView } from "./view";

/** The light of today's key on the ground, under everything else. */
export function drawGlow(canvas: SkCanvas, road: RoadArt, paints: WorldPaints, view: WorldView, x: number): void {
  "worklet";
  const alpha = (1 - view.open) * (1 - Math.min(1, view.names * 2)) * view.haze;
  if (alpha < 0.02) return;
  const week = road.weeks.find((one) => one.index === 0);
  const day = week?.days.find((one) => one.today);
  if (!day) return;
  canvas.save();
  canvas.concat(planeMatrix(view.cam, 0, x, 0));
  canvas.translate(day.x + 50, -DAY_DEPTH * 46);
  canvas.scale(210, 210);
  paints.glow.setAlphaf(alpha);
  canvas.drawRect({ x: -1, y: -1, width: 2, height: 2 }, paints.glow);
  canvas.restore();
}

/** Keys drawn one by one: while they join or part, or while one of them is held down. */
export function drawLoose(
  canvas: SkCanvas,
  week: WeekArt,
  paints: WorldPaints,
  view: WorldView,
  at: { x: number; y: number; deep: number; lift: number; join: number; alpha: number; full: number; there: number },
): void {
  "worklet";
  const { x, y, deep, lift, join, alpha, there } = at;
  const { plain, exam, today } = paints.key;
  const fade = (to: number) => {
    for (const key of [plain, exam, today]) {
      key.top.setAlphaf(to);
      key.side.setAlphaf(to);
      key.rim.setAlphaf(to);
    }
    paints.shadow.setAlphaf(to);
  };
  if (there < 1) fade(there);
  const bare = view.open < 0.5;
  const { press, down } = view;
  const held = press && press.on === "day" && press.at === week.index ? press.column : -1;
  plane(canvas, view, 0, x, y);
  if (join > 0.5) drawWide(canvas, paints, "plain", "shadow", deep);
  else for (const day of week.days) drawKey(canvas, paints, "plain", "shadow", day.x / PER_UNIT, deep, join);
  canvas.restore();
  // A programme's key is five days wide, also where a week has only two: the others come up beside them.
  if (at.full > 0.02)
    for (let column = 0; column < 5; column++) {
      if (week.days.some((day) => day.x === column * PER_UNIT)) continue;
      fade(at.full * there);
      plane(canvas, view, 0, x, y);
      drawKey(canvas, paints, "plain", "side", column, deep, join);
      canvas.restore();
      plane(canvas, view, lift * at.full, x, y);
      drawKey(canvas, paints, "plain", "top", column, deep, join);
      canvas.restore();
      fade(there);
    }
  for (const day of week.days) {
    const column = day.x / PER_UNIT;
    const mine = column === held ? lift * (1 - 0.72 * down) : lift;
    const kind = kindOfDay(week, day.today, bare && join < 0.5);
    const layers = layersOf(view.cam, x, y, mine);
    for (let layer = 0; layer < layers; layer++) {
      plane(canvas, view, (mine * layer) / layers, x, y);
      drawKey(canvas, paints, kind, "side", column, deep, join);
      canvas.restore();
    }
    plane(canvas, view, mine, x, y);
    drawKey(canvas, paints, kind, "top", column, deep, join);
    if (bare) drawDate(canvas, week, day, paints, alpha * there);
    canvas.restore();
  }
  if (there < 1) fade(1);
}

/** A week's days: as recordings while they rest, one by one while they move against each other. */
export function drawDays(
  canvas: SkCanvas,
  week: WeekArt,
  paints: WorldPaints,
  view: WorldView,
  road: RoadArt,
  x: number,
  y: number,
): void {
  "worklet";
  const { cam, open } = view;
  const quiet = 1 - ramp(open, 0.1, 0.5);
  if (week.word) {
    plane(canvas, view, 0, x, y);
    canvas.drawText(week.word, 6, -34, paints.word, paints.wordFont);
    canvas.restore();
  }
  if (week.days.length === 0) return;
  // Under its hours a week names its days before its near edge, where no lecture stands on them.
  const read = week.index < 2 || project(cam, 0, y, 0).scale > road.readable;
  if (open > 0.5 && road.dated && read && view.haze > 0.5) {
    plane(canvas, view, 0, x, y);
    for (const day of week.days)
      canvas.drawText(
        `${day.name} ${day.number}.`,
        day.x + 8,
        32,
        day.today ? paints.here : paints.name,
        paints.dayFont,
      );
    canvas.restore();
  }
  const deep = (DAY_DEPTH * (1 - open) + (road.depth + view.deep) * open) * PER_UNIT;
  const lift = (DAY_HEIGHT * (1 - open * 0.7) + waveAt(view, week.index, 0) * 0.35) * view.haze;
  const own = Math.abs(view.deep) < 0.004;
  const ready = open < 0.002 ? week.slabs.closed : open > 0.998 && own ? week.slabs.open : null;
  const held = view.press !== null && view.press.on === "day" && view.press.at === week.index && view.down > 0.01;
  if (!ready || held) {
    drawLoose(canvas, week, paints, view, { x, y, deep, lift, join: 0, alpha: quiet, full: 0, there: 1 });
    return;
  }
  const layers = layersOf(cam, x, y, lift);
  for (let layer = -1; layer <= layers; layer++) {
    plane(canvas, view, layer < 0 ? 0 : (lift * layer) / layers, x, y);
    canvas.drawPicture(ready[layer < 0 ? "shadow" : layer === layers ? "top" : "side"]);
    canvas.restore();
  }
}

/** The week we stand on: its near end lies behind the camera, so its keys are drawn only as far as they are seen. */
export function drawUnderFoot(
  canvas: SkCanvas,
  week: WeekArt,
  paints: WorldPaints,
  view: WorldView,
  road: RoadArt,
  x: number,
  y: number,
): void {
  "worklet";
  const { cam, open } = view;
  if (view.leaving || week.days.length === 0) return;
  const cut = cam.ty - (cam.dist - NEAREST) / Math.cos((cam.pitch * Math.PI) / 180);
  const deep = y + DAY_DEPTH * (1 - open) + (road.depth + view.deep) * open - cut;
  if (deep < 0.05) return;
  const lift = DAY_HEIGHT * (1 - open * 0.7) * view.haze;
  drawLoose(canvas, week, paints, view, {
    x,
    y: cut,
    deep: deep * PER_UNIT,
    lift,
    join: 0,
    alpha: 0,
    full: 0,
    there: 1,
  });
}
