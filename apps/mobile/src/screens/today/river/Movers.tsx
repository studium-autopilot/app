import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, { G, Path } from "react-native-svg";
import { RADIUS, RIVER } from "../../../ui/tokens";
import { Boat, BOAT, GRIP, Pole, Wake } from "./art/Boat";
import type { Cargo } from "./art/Cargo";
import { clothPath, poleOf, type FlagKind } from "./art/Marks";
import { flagScale } from "./flags";
import type { Frame } from "./frame";
import type { Light } from "../scene/light";
import { steady } from "../scene/pen";
import { swing, useLoop } from "../scene/useLoop";

const NATIVE = Platform.OS !== "web";
/** The boat stands a little larger on a phone's picture, or its people would be specks. */
const PHONE_BOAT = 1.16;
/** And larger than the land behind it: it is the nearest thing, and its books are to be counted. */
const LOADED = 1.32;
/** From the bow to the pole behind the stern. */
const STERN = 47;
/** Room around the boat for the swinging pole and the wake. */
const MARGIN = 24;

/** The boat, gliding to where the `x` of its day is; it rocks on the water, and its punter works the pole unless it is moored. */
export function MovingBoat({
  frame,
  light,
  x: day,
  moving,
  moored,
  cold,
  snowed,
  glide,
  cargo,
}: {
  frame: Frame;
  light: Light;
  x: number;
  moving: boolean;
  moored: boolean;
  cold: boolean;
  snowed: boolean;
  glide: boolean;
  cargo: Cargo;
}) {
  const s = (frame.s > 1 ? frame.s : PHONE_BOAT) * LOADED;
  // In the first weeks it waits where its stern and pole are still in the picture.
  const x = Math.max(STERN * s, day);
  const place = useRef(new Animated.Value(x)).current;
  useEffect(() => {
    if (!glide) {
      place.setValue(x);
      return;
    }
    const run = Animated.timing(place, {
      toValue: x,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    });
    run.start();
    return () => run.stop();
  }, [place, x, glide]);
  const rock = useLoop(moored ? 6800 : 4200, moving);
  const width = (BOAT.length + 2 * MARGIN) * s;
  const height = (BOAT.above + BOAT.below) * s;
  const left = -(BOAT.length + MARGIN) * s;
  const viewBox = `${left} ${-BOAT.above * s} ${width} ${height}`;
  const layer = { position: "absolute", left: 0, top: 0, width, height } as const;
  // The pole turns around the punter's hands: moved there and back, as a transform's origin is the view's middle.
  const gripX = GRIP.x * s - left - width / 2;
  const gripY = GRIP.y * s + BOAT.above * s - height / 2;
  return (
    <Animated.View
      style={[
        styles.layer,
        { width, height, left, top: frame.lane - BOAT.above * s, transform: [{ translateX: place }] },
      ]}
    >
      <Svg style={layer} viewBox={viewBox}>
        <Wake s={s} light={light} />
      </Svg>
      <Animated.View
        style={[
          layer,
          { transform: [{ translateY: swing(rock, 0, 1.3 * s) }, { rotate: swing(rock, -0.5, 0.6, "deg") }] },
        ]}
      >
        <Animated.View
          style={[
            layer,
            {
              transform: [
                { translateX: gripX },
                { translateY: gripY },
                { rotate: moored ? "4deg" : swing(rock, 7, -9, "deg") },
                { translateX: -gripX },
                { translateY: -gripY },
              ],
            },
          ]}
        >
          <Svg style={layer} viewBox={viewBox}>
            <Pole s={s} light={light} />
          </Svg>
        </Animated.View>
        <Svg style={layer} viewBox={viewBox}>
          <Boat s={s} light={light} cold={cold} snowed={snowed} cargo={cargo} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

/** The next date's cloth, flying from its pole (the pole stands in the still picture). */
export function FlyingCloth({
  frame,
  kind,
  x,
  y,
  moving,
}: {
  frame: Frame;
  kind: FlagKind;
  x: number;
  y: number;
  moving: boolean;
}) {
  const { s } = frame;
  const k = flagScale(s, true);
  const width = 12 * k;
  const wind = useLoop(1700, moving);
  const shift = (scale: number) => (-width / 2) * (1 - scale);
  return (
    <Animated.View
      style={[
        styles.layer,
        { left: x - s, top: y - poleOf(k) - s, width: width + 2 * s, height: 8 * k + 2 * s },
        {
          transform: [
            { translateX: swing(wind, 0, shift(0.86)) },
            { scaleX: swing(wind, 1, 0.86) },
            { skewY: swing(wind, -2, 5, "deg") },
          ],
        },
      ]}
    >
      <Svg width={width + 2 * s} height={8 * k + 2 * s}>
        <G transform={`translate(${s} ${s})`}>
          <Path
            d={clothPath(kind, k)}
            fill={RIVER[kind]}
            stroke={RIVER.flagEdge}
            strokeWidth={0.7 * s}
            strokeLinejoin="round"
          />
        </G>
      </Svg>
    </Animated.View>
  );
}

/** Lines of light on the water that come, drift and go. */
export function Ripples({ frame, light, moving }: { frame: Frame; light: Light; moving: boolean }) {
  const { width, height, water, s } = frame;
  const early = useLoop(7000, moving);
  const late = useLoop(9400, moving);
  const count = s > 1 ? 24 : 14;
  return (
    <>
      {[early, late].map((run, half) => (
        <Animated.View
          key={half}
          style={[
            StyleSheet.absoluteFill,
            styles.layer,
            {
              opacity: moving ? run.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: [0, 1, 1, 0] }) : 1,
              transform: [{ translateX: run.interpolate({ inputRange: [0, 1], outputRange: [-12, 14] }) }],
            },
          ]}
        >
          {Array.from({ length: count / 2 }, (_, i) => {
            const k = i * 2 + half;
            return (
              <View
                key={k}
                style={[
                  styles.ripple,
                  {
                    left: steady(k, 24) * width,
                    top: water + 5 * s + steady(k, 21) * (height - water - 24 * s),
                    width: (8 + steady(k, 22) * 20) * s,
                    height: 0.9 * s,
                    backgroundColor: RIVER.snow,
                    opacity: light.night ? 0.14 : 0.34,
                  },
                ]}
              />
            );
          })}
        </Animated.View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", pointerEvents: "none" },
  ripple: { position: "absolute", borderRadius: RADIUS.pill },
});
