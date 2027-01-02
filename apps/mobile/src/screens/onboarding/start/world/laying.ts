import { cancelAnimation, Easing, withDelay, withTiming } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import type { Lane, World } from "./useWorld";

/** Longest a rise takes, from the first block to the last at the horizon. */
const RISE = 6;

/** The tiles' clock, in seconds. */
export function coming() {
  "worklet";
  return withTiming(RISE, { duration: RISE * 1000, easing: Easing.linear });
}

export interface Laid {
  /** Milliseconds until its tiles begin to come and to turn; null where the first flight says when. */
  after: number | null;
  still: boolean;
  /** How much deeper than now the weeks were on the road before it. */
  deeper: number;
  /** The second at which its flags are set up; null without any. */
  flags: number | null;
}

/** Another road at the same place: from its first frame on it looks like the one before it, and then its tiles turn over. */
export function lay(world: World, lanes: readonly Lane[], { after, still, deeper, flags }: Laid): void {
  scheduleOnUI(() => {
    "worklet";
    cancelAnimation(world.boxes);
    world.lanes.value = lanes;
    // Before the first flight not even the first of them hangs in the air.
    world.boxes.value = still ? RISE : after === null ? -1 : 0;
    if (!still && after !== null) world.boxes.value = withDelay(after, coming());
    world.deep.value = still ? 0 : deeper;
    if (!still && after !== null)
      world.deep.value = withDelay(after, withTiming(0, { duration: 460, easing: Easing.inOut(Easing.quad) }));
    world.flagsAt.value = flags ?? 0;
    world.flags.value = withTiming(flags === null ? 0 : 1, { duration: 200 });
  });
}
