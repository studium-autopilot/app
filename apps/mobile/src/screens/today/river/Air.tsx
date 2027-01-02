import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { RADIUS, RIVER } from "../../../ui/tokens";
import type { Frame } from "./frame";
import { steady } from "../scene/pen";
import { useLoop } from "../scene/useLoop";

/** Two sheets of snowflakes at two speeds, each twice as tall as the sky, so a loop has no seam. Only while it moves. */
export function Snowfall({ frame, moving }: { frame: Frame; moving: boolean }) {
  const near = useLoop(11_000, moving);
  const far = useLoop(17_000, moving);
  if (!moving) return null;
  const { width, water, s } = frame;
  const fall = water + 10 * s;
  const count = s > 1 ? 30 : 17;
  return (
    <View style={[styles.sky, { height: fall }]}>
      {[near, far].map((run, sheet) => (
        <Animated.View
          key={sheet}
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ translateY: run.interpolate({ inputRange: [0, 1], outputRange: [-fall, 0] }) }] },
          ]}
        >
          {Array.from({ length: count * 2 }, (_, i) => {
            const flake = i % count;
            const r = (sheet ? 0.8 : 1.2 + steady(flake, 34) * 0.7) * s;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    left: steady(flake, 33 + sheet) * width,
                    top: steady(flake, 35 + sheet) * fall + (i >= count ? fall : 0),
                    width: 2 * r,
                    height: 2 * r,
                    backgroundColor: RIVER.snow,
                    opacity: sheet ? 0.55 : 0.9,
                  },
                ]}
              />
            );
          })}
        </Animated.View>
      ))}
    </View>
  );
}

function RisingLantern({ frame, i, x, moving }: { frame: Frame; i: number; x: number; moving: boolean }) {
  const { lane, s } = frame;
  const run = useLoop(9000 + steady(i, 44) * 6000, moving);
  const size = 18 * s;
  // Each begins its way elsewhere, so they don't leave the water together; at rest they hang where they began.
  const start = steady(i, 43);
  const way = (lane - 24 * s) * (0.7 + steady(i, 42) * 0.3);
  const share = [0, 1 - start, 1 - start + 0.001, 1];
  const height = [start, 1, 0, start];
  return (
    <Animated.View
      style={[
        styles.dot,
        { left: x - size / 2, top: lane - size, width: size, height: size },
        {
          opacity: run.interpolate({ inputRange: share, outputRange: [1 - start * 0.6, 0, 0.9, 1 - start * 0.6] }),
          transform: [
            { translateY: run.interpolate({ inputRange: share, outputRange: height.map((at) => -at * way) }) },
          ],
        },
      ]}
    >
      <Svg width={size} height={size} viewBox="-9 -9 18 18">
        <Circle r={8.6} fill={RIVER.glow} opacity={0.24} />
        <Path d="M-3.4 -4Q0 -6.8 3.4 -4L2 4H-2Z" fill={RIVER.ember} />
        <Circle cy={1.6} r={1.5} fill={RIVER.lamp} />
      </Svg>
    </Animated.View>
  );
}

/** Once every exam is written, lanterns rise from the river. */
export function RisingLanterns({ frame, moving }: { frame: Frame; moving: boolean }) {
  const count = frame.s > 1 ? 12 : 8;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <RisingLantern
          key={i}
          frame={frame}
          i={i}
          x={frame.width * (0.36 + ((i + steady(i, 41) * 0.7) / count) * 0.62)}
          moving={moving}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  sky: { position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden", pointerEvents: "none" },
  dot: { position: "absolute", borderRadius: RADIUS.pill, pointerEvents: "none" },
});
