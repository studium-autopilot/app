import type { SkCanvas } from "@shopify/react-native-skia";
import { drawRoad } from "./drawRoad";
import { drawTall } from "./flags";
import type { GroundFrame } from "./frame";
import type { WorldPaints } from "./paints";
import { FIRST, rehearsed } from "./rehearsed";
import { drawHaze } from "./sky";

/** One frame of the ground, the same on the phones' canvas and in the Windows app's worker. */
export function drawGround(canvas: SkCanvas, paints: WorldPaints, { view, lanes, sunk, act }: GroundFrame): void {
  "worklet";
  const first = lanes[0];
  if (first && (act === FIRST || (act > 0 && view.list))) rehearsed(canvas, first, paints, view, act);
  for (const lane of lanes) {
    // A road two over is out of the picture.
    if (Math.abs(lane.x + 2.5 - view.cam.tx) > 11) continue;
    const seen = lane.leaving ? { ...view, boxes: 9, sunk, leaving: true } : lane.fresh ? view : { ...view, boxes: 9 };
    if (seen.sunk < 1) drawRoad(canvas, lane.art, paints, seen, lane.x);
  }
  drawHaze(canvas, paints, view);
  for (const lane of lanes) if (lane.fresh) drawTall(canvas, lane.art, paints, view, lane.x);
}
