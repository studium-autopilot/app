import { Easing, withDelay, withSpring, withTiming, type WithSpringConfig } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import type { Camera } from "./camera";
import { fly } from "./flights";
import type { NameList } from "./names";
import type { Shot } from "./shots";
import type { World } from "./useWorld";
import type { Press } from "./view";

/** Slower than the camera's own way, so that one sees the days become the keys. */
const JOIN: WithSpringConfig = { mass: 1, stiffness: 54, damping: 15, overshootClamping: true };

/** The days of every week come together into the programmes' keys. */
export function join(world: World, list: NameList, cam: Camera, still: boolean): void {
  scheduleOnUI(() => {
    "worklet";
    world.list.value = list;
    world.moved.value = 1;
    world.roll.value = 0;
    world.hush.value = 1;
    world.lit.value = 0;
    world.names.value = still ? 1 : withSpring(1, JOIN);
    fly(world, { cam, open: 0, lid: null }, still);
  });
}

/** Other programmes on the same page: the keys take their new places, and the page begins at its top again. */
export function relay(world: World, list: NameList, cam: Camera, still: boolean): void {
  scheduleOnUI(() => {
    "worklet";
    const ease = { duration: 420, easing: Easing.bezier(0.3, 0, 0.1, 1) };
    world.list.value = list;
    world.moved.value = still ? 1 : 0;
    if (!still) world.moved.value = withTiming(1, ease);
    world.cam.ty.value = world.cam.ty.value - world.roll.value;
    world.roll.value = 0;
    world.cam.ty.value = still ? cam.ty : withTiming(cam.ty, ease);
  });
}

/**
 * A programme is chosen: its key parts into the days of this week and the others into the weeks before and after it. `list` is the
 * list as `anchored` lays it, `by` how far that moved everything; the camera moves with it, so nothing is seen of it.
 */
export function part(world: World, list: NameList, by: number, shot: Shot, still: boolean): void {
  scheduleOnUI(() => {
    "worklet";
    world.cam.ty.value = world.cam.ty.value - world.roll.value - by;
    world.roll.value = 0;
    world.list.value = list;
    world.moved.value = 1;
    world.chosen.value = list.anchor;
    world.hush.value = still ? 0 : withTiming(0, { duration: 110 });
    world.lit.value = 1;
    world.lit.value = withDelay(120, withTiming(0, { duration: 620, easing: Easing.out(Easing.quad) }));
    world.names.value = still ? 0 : withSpring(0, JOIN);
    fly(world, shot, still);
  });
}

/** Back from the programmes to the calendar without an answer. */
export function unjoin(world: World, shot: Shot, still: boolean): void {
  scheduleOnUI(() => {
    "worklet";
    world.cam.ty.value = world.cam.ty.value - world.roll.value;
    world.roll.value = 0;
    world.names.value = still ? 0 : withSpring(0, JOIN);
    fly(world, shot, still);
  });
}

/** A key gives way under the finger, and comes back when it lets go. */
export function hold(world: World, press: Press): void {
  "worklet";
  world.press.value = press;
  world.down.value = withTiming(1, { duration: 70 });
}

export function letGo(world: World): void {
  "worklet";
  world.down.value = withSpring(0, { mass: 0.6, stiffness: 380, damping: 15 });
}
