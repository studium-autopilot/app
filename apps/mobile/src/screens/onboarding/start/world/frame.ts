import type { SharedValue } from "react-native-reanimated";
import type { Lane, World } from "./useWorld";
import type { WorldView } from "./view";

/** One frame of the ground: everything that is another in the next one. */
export interface GroundFrame {
  view: WorldView;
  lanes: readonly Lane[];
  /** How far the lanes marked `leaving` have sunk. */
  sunk: number;
  /** Which of the coming pictures is drawn unseen with it (`rehearsed`); 0 for none. */
  act: number;
}

/** The page the ground lies on. */
export interface GroundPage {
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

/** The ground as it is now. */
export function frameOf(world: World, page: GroundPage): GroundFrame {
  "worklet";
  const { cam, ahead, aside, names, swell, lid, lidded } = world;
  const { width, height, under, foot, lift, words } = page;
  const up = lift.value * world.gives.value;
  const typing = Math.min(1, up / KEYBOARD);
  return {
    lanes: world.lanes.value,
    sunk: world.sunk.value,
    act: Math.ceil(world.act.value),
    view: {
      width,
      height,
      cam: {
        tx: cam.tx.value + aside.value,
        ty: cam.ty.value + ahead.value - world.roll.value * names.value,
        px: cam.px.value,
        py: cam.py.value - up * GIVES,
        dist: cam.dist.value,
        pitch: cam.pitch.value,
        focal: cam.focal.value,
      },
      open: world.open.value,
      boxes: world.boxes.value,
      haze: world.haze.value,
      stretch: world.stretch.value,
      sunk: 0,
      leaving: false,
      names: names.value,
      list: world.list.value,
      moved: world.moved.value,
      press: world.press.value,
      down: world.down.value,
      hush: world.hush.value,
      lit: world.lit.value,
      chosen: world.chosen.value,
      wave: swell.value > 0 ? world.wave.value : 0,
      swell: swell.value,
      under,
      foot,
      deep: world.deep.value,
      lid: typing > 0 ? words : lid.value,
      lidded: Math.max(typing, lidded.value),
      sky: world.sky.value * (1 - typing),
      aside: aside.value * -9 - (cam.tx.value - 2.5) * 7,
      flags: world.flags.value,
      flagsAt: world.flagsAt.value,
      spot: world.spot.value,
      cleared: world.cleared.value,
      alone: world.alone.value,
    },
  };
}
