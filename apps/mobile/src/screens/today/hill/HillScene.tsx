import { useMemo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { textScale, Txt } from "../../../ui";
import { SmallScene } from "../scene/SmallScene";
import type { SkyNow } from "../scene/useSky";
import { hillFrame } from "./hillFrame";
import type { HillView } from "./hillModel";
import { birdShapes, hillShapes, valleyShapes } from "./landShapes";
import { useWalk } from "./useWalk";
import { Walker } from "./Walker";
import { walkShapes } from "./walkShapes";

/** The signposts' numbers, in the drawing's measure. */
const NUMBER = 9.8;

export interface HillSceneProps {
  width: number;
  height: number;
  sky: SkyNow;
  month: number;
  view: Pick<HillView, "here" | "goal" | "reached" | "signs">;
  inFront: boolean;
  still: boolean;
}

/** The Österberg over Tübingen; the flag, the birds and the student on their way up move. */
export function HillScene({ width, height, sky, month, view, inFront, still }: HillSceneProps) {
  const { light, sun } = sky;
  const { here, goal, reached, signs } = view;
  const { fontScale } = useWindowDimensions();
  const frame = useMemo(() => hillFrame(width, height), [width, height]);
  const { from, onArrived } = useWalk(here, inFront, still);
  const land = useMemo(
    () => [...birdShapes(frame, light), ...valleyShapes(frame, light), ...hillShapes(frame, light, month)],
    [frame, light, month],
  );
  const walk = useMemo(
    () => walkShapes(frame, light, { here: from, goal, reached: reached && from === here, signs, month }),
    [frame, light, from, here, goal, reached, signs, month],
  );
  const shapes = useMemo(() => [...land, ...walk.shapes], [land, walk]);
  const { s, left, ground } = frame;
  const up = light.night ? 122 : 100 + 22 * Math.min(1, Math.max(0, sun.altitude) / 15);
  // The boards don't grow with the text size, nor do their numbers.
  const size = (NUMBER * s) / textScale("label", fontScale);
  return (
    <SmallScene
      frame={frame}
      sky={sky}
      orb={{ x: left + (light.night ? 138 : 134) * s, y: ground - up * s }}
      cloud={{ x: left + 162 * s, y: ground - 140 * s }}
      shapes={shapes}
      moving={inFront && !still}
    >
      {walk.labels.map(({ key, text, x, y, ink }) => (
        <View key={key} style={[styles.sign, { left: x - 12 * s, width: 24 * s, top: y - 8 * s, height: 16 * s }]}>
          <Txt variant="label" tabular style={{ color: ink, fontSize: size, lineHeight: size * 1.3 }}>
            {text}
          </Txt>
        </View>
      ))}
      <Walker
        key={`${from}/${here}`}
        frame={frame}
        light={light}
        month={month}
        from={from}
        to={here}
        reached={reached}
        walking={inFront}
        onArrived={onArrived}
      />
    </SmallScene>
  );
}

const styles = StyleSheet.create({
  sign: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
