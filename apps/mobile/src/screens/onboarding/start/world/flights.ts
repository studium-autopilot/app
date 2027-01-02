import {
  cancelAnimation,
  Easing,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type EasingFunctionFactory,
  type WithSpringConfig,
} from "react-native-reanimated";
import type { Camera } from "./camera";
import { coming } from "./laying";
import type { Shot } from "./shots";
import { FIELDS, type World } from "./useWorld";

/** How the camera comes to rest: with weight, without swinging. */
export const GLIDE: WithSpringConfig = { mass: 1, stiffness: 62, damping: 15.5, overshootClamping: false };

/** Moves the camera to a shot; `still` cuts there, for Reduce Motion. */
export function fly(world: World, shot: Shot, still: boolean, how?: WithSpringConfig): void {
  "worklet";
  // Not as a default in the list above: what stands there isn't taken along to the UI thread.
  const spring = how ?? GLIDE;
  world.heading.value = shot.cam.tx;
  for (const field of FIELDS) world.cam[field].value = still ? shot.cam[field] : withSpring(shot.cam[field], spring);
  world.open.value = still ? shot.open : withSpring(shot.open, { ...spring, overshootClamping: true });
  if (shot.lid !== null) {
    if (world.lidded.value < 0.05) world.lid.value = shot.lid;
    else world.lid.value = still ? shot.lid : withSpring(shot.lid, spring);
  }
  const lids = shot.lid === null ? 0 : 1;
  world.lidded.value = still ? lids : withSpring(lids, { ...spring, overshootClamping: true });
}

/** The tiles between the camera and the one it goes close to make way for as long as it stays there; null: they are back. */
export function clearFor(world: World, spot: { x: number; y: number } | null): void {
  if (spot) world.spot.value = spot;
  world.cleared.value = withTiming(spot ? 1 : 0, { duration: spot ? 420 : 300, easing: Easing.inOut(Easing.quad) });
}

/** The last way, in one breath: every part of the camera on the same clock, so that it ends exactly where it is said. */
export function swoop(world: World, cam: Camera, duration: number, easing: EasingFunctionFactory): void {
  world.heading.value = cam.tx;
  for (const field of FIELDS) world.cam[field].value = withTiming(cam[field], { duration, easing });
}

/** The very first way: on over the last weeks, slowing down until today lies before us. */
export function flyIn(world: World, shot: Shot): void {
  world.act.value = 0;
  const long = { duration: 1700, easing: Easing.bezier(0.3, 0.1, 0.2, 1) };
  world.heading.value = shot.cam.tx;
  world.cam.ty.value = withTiming(shot.cam.ty, long);
  world.cam.pitch.value = withTiming(shot.cam.pitch, long);
  // The days open into their hours as we come to rest over them.
  world.open.value = withDelay(620, withSpring(1, { mass: 1, stiffness: 52, damping: 15, overshootClamping: true }));
  // Its tiles come down once the days are open. The road was laid while the mark still beat its wings, however long that took.
  world.boxes.value = withDelay(1080, withSequence(withTiming(0, { duration: 1 }), coming()));
}

/** While the university answers a wave runs over the weeks, again and again. */
export function wait(world: World, on: boolean): void {
  if (on) {
    world.wave.value = 0;
    world.wave.value = withRepeat(withTiming(600, { duration: 600_000, easing: Easing.linear }), -1, false);
  }
  world.swell.value = withTiming(on ? 1 : 0, { duration: on ? 200 : 320 }, (finished) => {
    "worklet";
    // Flat now: left running it would have the whole road drawn anew for every frame, seen by nobody.
    if (finished && !on) cancelAnimation(world.wave);
  });
}
