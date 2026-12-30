import { memo, useEffect, useMemo, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { POSTER, RADIUS, useReduceMotion } from "../../ui";
import { ringsOf, type Pill, type Ring, type RingModule } from "./ringModel";

/** A chapter still locked: a groove in the field. A dimmed yellow on the cobalt would be a grey. */
const GROOVE = 0.15;
const TURN_MS = 1100;
const LIGHT_MS = 260;
/** The light runs round the lock once in this time, after the rings have mostly settled. */
const SWEEP_MS = 620;
const SETTLED_MS = 420;

/**
 * The Lernplan as a lock on a poster: the rings come in twisted against each other, turn into line, and the light runs round what
 * `modules` says is lit. Lit chapters change later one by one (an assistant's turn); `open` spins the rings and lights them all.
 * Under Reduce Motion everything stands in its place at once and only fades.
 */
export function PlanRings({
  modules,
  size,
  open = false,
}: {
  modules: readonly RingModule[];
  size: number;
  open?: boolean;
}) {
  const rings = useMemo(() => ringsOf(modules, size), [modules, size]);
  const reduce = useReduceMotion();
  return (
    <View pointerEvents="none" style={{ width: size, height: size }}>
      {rings.map((ring, i) => (
        <RingView
          key={ring.code}
          ring={ring}
          size={size}
          colour={POSTER.rings[i % POSTER.rings.length]!}
          twist={(i % 2 ? -1 : 1) * (70 + i * 22)}
          open={open}
          reduce={reduce}
        />
      ))}
    </View>
  );
}

function RingView({
  ring,
  size,
  colour,
  twist,
  open,
  reduce,
}: {
  ring: Ring;
  size: number;
  colour: string;
  /** How far, and which way, the ring is turned out of line, in degrees. */
  twist: number;
  open: boolean;
  reduce: boolean;
}) {
  // 0 out of line, 1 in line, 2 turned on as the lock opens.
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return turn.setValue(1);
    const move = Animated.timing(turn, {
      toValue: open ? 2 : 1,
      duration: TURN_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [open, reduce, turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1, 2], outputRange: [`${twist}deg`, "0deg", `${-twist}deg`] });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
      {ring.segments.map(({ lit, pills }, i) => (
        <Segment
          key={i}
          pills={pills}
          centre={size / 2}
          radius={ring.radius}
          width={ring.width}
          colour={colour}
          lit={lit || open}
          after={reduce || open ? 0 : SETTLED_MS + (SWEEP_MS * i) / ring.segments.length}
        />
      ))}
    </Animated.View>
  );
}

const Segment = memo(function Segment({
  pills,
  centre,
  radius,
  width,
  colour,
  lit,
  after,
}: {
  pills: readonly Pill[];
  centre: number;
  radius: number;
  width: number;
  colour: string;
  lit: boolean;
  after: number;
}) {
  const [light] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const move = Animated.timing(light, {
      toValue: lit ? 1 : 0,
      delay: lit ? after : 0,
      duration: LIGHT_MS,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [lit, after, light]);
  const arc = (fill: string) =>
    pills.map(({ angle, length }) => (
      <View
        key={angle}
        style={[
          styles.pill,
          {
            left: centre - length / 2,
            top: centre - width / 2,
            width: length,
            height: width,
            backgroundColor: fill,
            transform: [{ rotate: `${angle}deg` }, { translateY: -radius }],
          },
        ]}
      />
    ));
  // The pills overlap: faded one by one the seams would show, so an arc fades as one picture.
  return (
    <>
      <View needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, { opacity: GROOVE }]}>
        {arc(POSTER.text)}
      </View>
      {lit ? (
        <Animated.View needsOffscreenAlphaCompositing style={[StyleSheet.absoluteFill, { opacity: light }]}>
          {arc(colour)}
        </Animated.View>
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  pill: { position: "absolute", borderRadius: RADIUS.pill },
});
