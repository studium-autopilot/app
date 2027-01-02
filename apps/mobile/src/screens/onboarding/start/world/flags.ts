import type { SkCanvas } from "@shopify/react-native-skia";
import type { RoadArt, WeekArt } from "./art";
import { horizonOf, project } from "./camera";
import type { WorldPaints } from "./paints";
import { BOX_HEIGHT, DAY_HEIGHT, risen, weekStart, type WorldView } from "./view";

/** A flag stands this high, and how much wider its picture is than high. */
const FLAG = { high: 1.25, wide: 0.62 };

/**
 * The deadlines and exams of a week: flags, as on Heute's river. They stand upright, so they are drawn on the screen itself; what
 * of them stands higher than the horizon stands before the town (`before`), not under it.
 */
export function drawFlags(
  canvas: SkCanvas,
  week: WeekArt,
  paints: WorldPaints,
  view: WorldView,
  x: number,
  y: number,
  depth: number,
  before: boolean,
): void {
  "worklet";
  const horizon = horizonOf(view.cam) + 8;
  const upright = Math.cos((view.cam.pitch * Math.PI) / 180);
  if (week.flags.length === 0 || view.flags < 0.02 || upright < 0.12) return;
  for (const flag of week.flags) {
    const up = risen(view.boxes - view.flagsAt - week.index * 0.07);
    if (up <= 0.02) continue;
    const at = project(view.cam, x + flag.column + 0.86, y + flag.up * depth, DAY_HEIGHT + BOX_HEIGHT);
    if (at.y > view.height + 200 || at.scale < 6) continue;
    const high = FLAG.high * at.scale * Math.min(1, up) * upright * 1.2;
    if (at.y - high < horizon !== before) continue;
    const wide = FLAG.high * FLAG.wide * at.scale;
    paints.flat.setAlphaf(Math.min(1, view.flags * (at.scale / 14)));
    canvas.drawImageRect(
      paints.flags[flag.kind].image,
      paints.flags[flag.kind].whole,
      { x: at.x, y: at.y - high, width: wide, height: high },
      paints.flat,
    );
  }
  paints.flat.setAlphaf(1);
}

/** The flags near enough to reach up before the sky: drawn after it. */
export function drawTall(canvas: SkCanvas, road: RoadArt, paints: WorldPaints, view: WorldView, x: number): void {
  "worklet";
  if (view.open <= 0.5 || view.names > 0 || view.leaving || view.flags < 0.02) return;
  for (let i = road.weeks.length - 1; i >= 0; i--) {
    const week = road.weeks[i];
    if (!week || week.index < 0 || week.index > 4 || week.flags.length === 0) continue;
    drawFlags(
      canvas,
      week,
      paints,
      view,
      x,
      weekStart(week.index, view.open, road.depth + view.deep),
      road.depth + view.deep,
      true,
    );
  }
}
