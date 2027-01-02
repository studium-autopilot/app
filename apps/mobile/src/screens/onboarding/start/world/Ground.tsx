import { Canvas, Picture, Skia } from "@shopify/react-native-skia";
import { useDerivedValue, type SharedValue } from "react-native-reanimated";
import { drawRoad } from "./drawRoad";
import { drawTall } from "./flags";
import type { WorldPaints } from "./paints";
import { FIRST, rehearsed } from "./rehearsal";
import { drawHaze } from "./sky";
import type { World } from "./useWorld";
import type { WorldView as FrameView } from "./view";

export interface GroundProps {
  world: World;
  paints: WorldPaints;
  width: number;
  height: number;
  /** Where the programmes run in under their title. */
  under: number;
  foot: number;
  /** How high the keyboard stands, and down to where the sign-in's words then reach. */
  lift: SharedValue<number>;
  words: number;
}

/** How much of the keyboard's height the road goes up by, and how high a keyboard is at least. */
const GIVES = 0.94;
const KEYBOARD = 250;

/** The ground, drawn anew for every frame in which the camera or something on it moves, and in no other. */
export function Ground({ world, paints, width, height, under, foot, lift, words }: GroundProps) {
  const { cam, open, boxes, haze, stretch, sunk, ahead, aside, lanes } = world;
  const { names, list, moved, roll, press, down, hush, lit, chosen, wave, swell, act } = world;
  const { deep, lid, lidded, sky, flags, flagsAt, spot, cleared, alone, gives } = world;
  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, width, height));
    const up = lift.value * gives.value;
    const typing = Math.min(1, up / KEYBOARD);
    const view: FrameView = {
      width,
      height,
      cam: {
        tx: cam.tx.value + aside.value,
        ty: cam.ty.value + ahead.value - roll.value * names.value,
        px: cam.px.value,
        py: cam.py.value - up * GIVES,
        dist: cam.dist.value,
        pitch: cam.pitch.value,
        focal: cam.focal.value,
      },
      open: open.value,
      boxes: boxes.value,
      haze: haze.value,
      stretch: stretch.value,
      sunk: 0,
      leaving: false,
      names: names.value,
      list: list.value,
      moved: moved.value,
      press: press.value,
      down: down.value,
      hush: hush.value,
      lit: lit.value,
      chosen: chosen.value,
      wave: swell.value > 0 ? wave.value : 0,
      swell: swell.value,
      under,
      foot,
      deep: deep.value,
      lid: typing > 0 ? words : lid.value,
      lidded: Math.max(typing, lidded.value),
      sky: sky.value * (1 - typing),
      aside: aside.value * -9 - (cam.tx.value - 2.5) * 7,
      flags: flags.value,
      flagsAt: flagsAt.value,
      spot: spot.value,
      cleared: cleared.value,
      alone: alone.value,
    };
    const first = lanes.value[0];
    const now = Math.ceil(act.value);
    if (first && (now === FIRST || (now > 0 && list.value))) rehearsed(canvas, first, paints, view, now);
    for (const lane of lanes.value) {
      // A road two over is out of the picture.
      if (Math.abs(lane.x + 2.5 - view.cam.tx) > 11) continue;
      const seen = lane.leaving
        ? { ...view, boxes: 9, sunk: sunk.value, leaving: true }
        : lane.fresh
          ? view
          : { ...view, boxes: 9 };
      if (seen.sunk < 1) drawRoad(canvas, lane.art, paints, seen, lane.x);
    }
    drawHaze(canvas, paints, view);
    for (const lane of lanes.value) {
      if (!lane.fresh) continue;
      drawTall(canvas, lane.art, paints, view, lane.x);
    }
    return recorder.finishRecordingAsPicture();
  });
  return (
    <Canvas style={styles.canvas} pointerEvents="none">
      <Picture picture={picture} />
    </Canvas>
  );
}

// One object, not a list: in the browser the canvas is an element of the page, which takes no lists.
const styles = {
  canvas: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "transparent" },
} as const;
