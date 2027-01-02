import { useState } from "react";
import { useAnimatedReaction } from "react-native-reanimated";
import type { Look } from "../ground/useLook.web";
import { saySluggish } from "../ground/useSluggish.web";
import { lateness } from "../stage/sluggish";
import { frameOf, type GroundPage } from "./frame";
import type { World } from "./useWorld";

export interface GroundProps extends GroundPage {
  world: World;
  look: Look;
}

/** Says to the worker how the ground lies, for every frame in which something on it moves. What it draws is there already (`useDawn`). */
export function Ground({ world, look, width, height, under, foot, lift, words }: GroundProps) {
  const { show, always } = look.stage();
  const [late] = useState(lateness);
  useAnimatedReaction(
    () => frameOf(world, { width, height, under, foot, lift, words }),
    (frame) => {
      show(frame);
      if (late(performance.now()) && !always) saySluggish();
    },
  );
  return null;
}
