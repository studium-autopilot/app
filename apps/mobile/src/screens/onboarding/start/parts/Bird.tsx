import { useEffect, useRef, useState } from "react";
import { Image, Platform, StyleSheet, useColorScheme, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import light from "../../../../../assets/splash-icon.png";
import dark from "../../../../../assets/splash-icon-dark.png";
import { holdSplash, releaseSplash } from "../../../../runtime/splashHold";
import { horizonOf } from "../world/camera";
import type { Frame } from "../world/shots";
import type { World } from "../world/useWorld";
import { FADES } from "./Show";

/** The mark as the splash shows it. */
const SIZE = 96;
/** How small it is ahead of us, and how high it flies there: between the page's words and the roofs of the town. */
const FAR = 0.56;
const NEAR = 0.32;
const HIGH = 118;
/** How small it is once it has reached the town. */
const TOWN = 0.13;
/**
 * In the Windows app the mark flies over a picture as large as the window, which is painted anew with every move in the same layer: it
 * gets its own, and hangs still once it is there, or typing under it would stutter.
 */
const HOVERS = Platform.OS !== "web";
const OWN_LAYER = HOVERS ? null : ({ willChange: "transform" } as ViewStyle);

/**
 * Where the mark is: ahead of us over the road, in the town where it asks the university, or past us. Coming back it brings what it
 * was told: the tiles turn over as it passes them.
 */
export type Errand = "ahead" | "town" | "past";

interface BirdProps {
  frame: Frame;
  world: World;
  /** 1 once it has flown over us and out of the picture. */
  away: SharedValue<number>;
  /** How high the keyboard stands. */
  lift: SharedValue<number>;
  errand: Errand;
  /** Where the page's words end. */
  words: SharedValue<number>;
  /** How high the town stands over the horizon. */
  roofs: number;
  /** Where the page's words need its place. */
  hidden: boolean;
  still: boolean;
  /** The road is there: until then it beats its wings where the splash had it. */
  flies: boolean;
  /** The first picture stands. */
  onDrawn: () => void;
}

/**
 * The mark: on the splash it lies still in the middle; then it beats its wings once and flies ahead over the road, where it stays in
 * the distance, leaning into every turn. It is the one who goes to the university: off to the town and back to us with the answer.
 * When the ground stands up it passes over us and out of the picture.
 */
export function Bird({ frame, world, away, lift, errand, words, roofs, hidden, still, flies, onDrawn }: BirdProps) {
  const source = useColorScheme() === "dark" ? dark : light;
  const flown = useSharedValue(0);
  const wings = useSharedValue(0);
  const drift = useSharedValue(0);
  const hover = useSharedValue(0);
  // The splash goes only once this mark lies under it, and nothing heavy may stand between the two.
  useState(holdSplash);
  const waits = useRef(2);
  const [drawn, setDrawn] = useState(false);
  const loaded = () => {
    waits.current -= 1;
    if (waits.current === 0) requestAnimationFrame(() => setDrawn(true));
  };
  useEffect(() => {
    if (!drawn) return;
    releaseSplash();
    const id = setTimeout(onDrawn, 60);
    return () => clearTimeout(id);
    // Once, with the first picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawn]);
  const seen = useSharedValue(1);
  useEffect(() => {
    if (hidden || seen.value === 0) seen.value = withTiming(hidden ? 0 : 1, { duration: 200, ...FADES });
  }, [hidden, seen]);
  useEffect(() => {
    if (!drawn || (still && !flies)) return;
    // On its way already: it arrives, and isn't taken away once more.
    if (still && flown.value > 0) return;
    if (still) {
      // It isn't seen to move: gone from the middle, then there over the road.
      const back = withDelay(60, withTiming(1, { duration: 260, ...FADES }), ReduceMotion.Never);
      seen.value = withSequence(ReduceMotion.Never, withTiming(0, { duration: 160, ...FADES }), back);
      flown.value = withDelay(180, withTiming(1, { duration: 1, ...FADES }), ReduceMotion.Never);
      return;
    }
    if (!flies) {
      const calmly = (duration: number) => ({ duration, easing: Easing.inOut(Easing.quad) });
      wings.value = withDelay(
        60,
        withRepeat(
          withSequence(withTiming(-0.55, calmly(260)), withTiming(0.7, calmly(300)), withTiming(0, calmly(280))),
          -1,
        ),
      );
      hover.value = withDelay(60, withRepeat(withSequence(withTiming(1, calmly(420)), withTiming(0, calmly(420))), -1));
      return;
    }
    const beat = { duration: 150, easing: Easing.inOut(Easing.quad) };
    wings.value = withSequence(
      withTiming(-0.75, { duration: 150, easing: Easing.out(Easing.quad) }),
      withTiming(1, beat),
      withTiming(-0.5, beat),
      withTiming(0.6, beat),
      withSpring(0, { mass: 1, stiffness: 90, damping: 9 }),
    );
    hover.value = withTiming(0, { duration: 300 });
    flown.value = withDelay(110, withTiming(1, { duration: 1250, easing: Easing.bezier(0.3, 0, 0.12, 1) }));
    if (!HOVERS) return;
    drift.value = withDelay(
      1700,
      withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
  }, [still, drawn, flies, flown, wings, hover, drift, seen]);
  // From one errand to the next: `leg` runs from 0 to 1 on every way.
  const from = useSharedValue<Errand>("ahead");
  const to = useSharedValue<Errand>("ahead");
  const leg = useSharedValue(1);
  const was = useRef<Errand>("ahead");
  useEffect(() => {
    if (was.current === errand) return;
    from.value = was.current;
    to.value = errand;
    was.current = errand;
    leg.value = 0;
    const takes = errand === "past" ? 1050 : errand === "town" ? 1500 : 900;
    const how = errand === "past" ? Easing.bezier(0.5, 0, 0.75, 0.6) : Easing.bezier(0.35, 0, 0.2, 1);
    leg.value = still ? 1 : withTiming(1, { duration: takes, easing: how });
    if (still) return;
    // It beats its wings as long as it flies.
    const beat = { duration: 150, easing: Easing.inOut(Easing.quad) };
    const stroke = withSequence(withTiming(-0.75, beat), withTiming(0.8, beat));
    wings.value = withSequence(
      withRepeat(stroke, Math.ceil(takes / 300)),
      withSpring(0, { mass: 1, stiffness: 90, damping: 9 }),
    );
  }, [errand, still, from, to, leg, wings]);
  const { cam, aside, heading } = world;
  const body = useAnimatedStyle(() => {
    const at = horizonOf({
      tx: 0,
      ty: 0,
      px: 0,
      py: cam.py.value,
      dist: cam.dist.value,
      pitch: cam.pitch.value,
      focal: cam.focal.value,
    });
    const p = flown.value;
    const out = away.value;
    const poseOf = (one: Errand, comes: boolean) => {
      if (one === "town") return { x: frame.width * 0.66, y: Math.max(-60, at - 44), scale: TOWN };
      // It goes by close under us, and comes from behind over our shoulder.
      if (one === "past")
        return comes
          ? { x: frame.width * 0.7, y: -SIZE, scale: 2.4 }
          : { x: frame.width * 0.36, y: frame.height + SIZE * 2, scale: 3.4 };
      // Under many words it is further off: smaller, and close over the roofs.
      const room = at - roofs - words.value;
      const far = Math.max(NEAR, Math.min(FAR, (room * 0.56) / SIZE));
      const high = Math.max(-200, at > 0 ? Math.max(at - HIGH, words.value + room / 2) : at - HIGH) + drift.value * 4;
      return {
        x: frame.width / 2 + (cam.px.value - frame.width / 2) * p - aside.value * 9,
        y: frame.height / 2 + (high - frame.height / 2) * p,
        scale: 1 + (far - 1) * p,
      };
    };
    const a = poseOf(from.value, true);
    const b = poseOf(to.value, false);
    const k = leg.value;
    const x = a.x + (b.x - a.x) * k;
    const y = a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * (to.value === "town" ? 46 : 0);
    const size = a.scale * Math.pow(b.scale / a.scale, k);
    return {
      transform: [
        { translateX: x - SIZE / 2 },
        { translateY: y - SIZE / 2 - out * frame.height * 0.75 - hover.value * 9 },
        { scale: size * (1 + out * 5) },
        { rotate: `${Math.max(-16, Math.min(16, (heading.value - cam.tx.value) * 2.6 + aside.value * 5))}deg` },
      ],
      // Over the keyboard there is no sky left for it.
      opacity: (out > 0.85 ? (1 - out) / 0.15 : 1) * seen.value * Math.max(0, 1 - lift.value / 120),
    };
  });
  const left = useAnimatedStyle(() => ({ transform: [{ skewY: `${wings.value * 22 + drift.value * 3}deg` }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ skewY: `${-wings.value * 22 - drift.value * 3}deg` }] }));
  return (
    <Animated.View style={[styles.body, OWN_LAYER, body]} pointerEvents="none" accessible={false}>
      <Animated.View style={[styles.wing, styles.left, OWN_LAYER, left]}>
        <Image source={source} style={styles.mark} fadeDuration={0} onLoad={loaded} />
      </Animated.View>
      <Animated.View style={[styles.wing, styles.right, OWN_LAYER, right]}>
        <View style={styles.shift}>
          <Image source={source} style={styles.mark} fadeDuration={0} onLoad={loaded} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  body: { position: "absolute", left: 0, top: 0, width: SIZE, height: SIZE },
  wing: { position: "absolute", top: 0, width: SIZE / 2, height: SIZE, overflow: "hidden" },
  // Each wing turns about the spine.
  left: { left: 0, transformOrigin: "right center" },
  right: { left: SIZE / 2, transformOrigin: "left center" },
  shift: { marginLeft: -SIZE / 2 },
  mark: { width: SIZE, height: SIZE },
});
