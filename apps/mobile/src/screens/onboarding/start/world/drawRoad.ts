import type { SkCanvas } from "@shopify/react-native-skia";
import type { RoadArt } from "./art";
import { drawBlocks } from "./blocks";
import { depthOf, horizonOf, project } from "./camera";
import { drawFlags } from "./flags";
import { drawDays, drawGlow, drawUnderFoot } from "./keys";
import type { WorldPaints } from "./paints";
import { drawJoining, drawNames } from "./rows";
import { NEAREST, weekStart, type WorldView } from "./view";

/** The whole ground from the horizon to the student's feet, far to near. */
export function drawRoad(canvas: SkCanvas, road: RoadArt, paints: WorldPaints, view: WorldView, x: number): void {
  "worklet";
  const { cam, open, list, names, alone } = view;
  // Above the horizon there is no ground: a recording looked up there would come back empty.
  const horizon = Math.max(0, horizonOf(cam) + 3);
  if (horizon >= view.height) return;
  canvas.save();
  canvas.clipRect({ x: 0, y: horizon, width: view.width, height: view.height - horizon }, 1, false);
  if (list && names > 0.004 && x === list.x) {
    if (names > 0.996) drawNames(canvas, list, paints, view);
    else drawJoining(canvas, road, list, paints, view, x);
    canvas.restore();
    return;
  }
  if (names > 0.5) {
    canvas.restore();
    return;
  }
  drawGlow(canvas, road, paints, view, x);
  let fading = false;
  for (let i = road.weeks.length - 1; i >= 0; i--) {
    const week = road.weeks[i];
    if (!week) continue;
    const y = weekStart(week.index, open, road.depth + view.deep);
    const near = depthOf(cam, y);
    if (near > 60) continue;
    const goes = alone > 0 && week.index !== 0;
    if (goes && alone > 0.98) continue;
    // One layer for all that go: each by itself would show through where they overlap.
    if (goes && !fading) {
      paints.sky.setAlphaf(1 - alone);
      canvas.saveLayer(paints.sky);
      paints.sky.setAlphaf(1);
    } else if (!goes && fading) canvas.restore();
    fading = goes;
    if (near < NEAREST && cam.pitch < 80) {
      drawUnderFoot(canvas, week, paints, view, road, x, y);
      if (open > 0.5 && week.index >= 0 && depthOf(cam, y + road.depth) > NEAREST) {
        drawBlocks(canvas, week, paints, view, x, y, true);
        if (!view.leaving) drawFlags(canvas, week, paints, view, x, y, road.depth + view.deep, false);
      }
      continue;
    }
    if (!view.leaving) drawDays(canvas, week, paints, view, road, x, y);
    if (open > 0.02) drawBlocks(canvas, week, paints, view, x, y, project(cam, 0, y, 0).scale > road.readable);
    if (open > 0.5 && !view.leaving) drawFlags(canvas, week, paints, view, x, y, road.depth + view.deep, false);
  }
  if (fading) canvas.restore();
  canvas.restore();
}
