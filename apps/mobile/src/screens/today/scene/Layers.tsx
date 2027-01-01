import { memo, useMemo } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { layersOf, type Move, type SceneFrame, type Shape } from "./drawing";
import { swing, useLoop } from "./useLoop";

/** Three blows of the mallet, then a rest: a share of the loop and the arm's angle. */
const BLOWS = [0, 1, 2].flatMap((blow) => [
  [blow * 0.13, 0],
  [blow * 0.13 + 0.055, -32],
  [blow * 0.13 + 0.07, 9],
  [blow * 0.13 + 0.11, 0],
]);

type Transform = Exclude<Animated.WithAnimatedValue<ViewStyle["transform"]>, string | undefined>;

/** How long one run of each kind's movement takes. */
const RUN: Readonly<Record<Move["kind"], number>> = {
  rope: 5200,
  steam: 5200,
  breath: 5200,
  flag: 2600,
  pen: 2600,
  arm: 9000,
  birds: 19_000,
};

/** How each kind of thing moves in one `run` of its loop. */
function moveOf({ kind, mirrored }: Move, run: Animated.Value, s: number): Exclude<Transform, undefined> {
  switch (kind) {
    case "rope":
      return [{ rotate: swing(run, -2.4, 2.4, "deg") }];
    case "flag":
      return [{ skewY: swing(run, -2, 4, "deg") }, { scaleX: swing(run, 1, 0.9) }];
    case "pen":
      return [{ rotate: swing(run, -2, 1.6, "deg") }];
    case "steam":
      return [{ translateY: swing(run, 0.8 * s, -1.6 * s) }, { scaleX: swing(run, 0.8, 1.15) }];
    case "breath":
      return [{ scaleY: swing(run, 1, 1.05) }];
    case "birds":
      return [{ translateX: swing(run, 0, 22 * s) }, { translateY: swing(run, 0, -6 * s) }];
    case "arm":
      return [
        {
          rotate: run.interpolate({
            inputRange: [...BLOWS.map(([at = 0]) => at), 1],
            outputRange: [...BLOWS.map(([, angle = 0]) => `${mirrored ? -angle : angle}deg`), "0deg"],
          }),
        },
      ];
  }
}

/** Plain paths, inside an `Svg`. */
export function Paths({ shapes }: { shapes: readonly Shape[] }) {
  return shapes.map((shape) => (
    <Path
      key={shape.key}
      d={shape.d}
      fill={shape.fill ?? "none"}
      stroke={shape.stroke}
      strokeWidth={shape.width}
      strokeDasharray={shape.dash}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={shape.opacity}
    />
  ));
}

/** Paths in one drawing of the picture's size. */
export function Drawing({ width, height, shapes }: { width: number; height: number; shapes: readonly Shape[] }) {
  return (
    <Svg width={width} height={height}>
      <Paths shapes={shapes} />
    </Svg>
  );
}

/** A part that moves about its point, on a loop of its own. */
function MovingLayer({
  frame: { width, height, s },
  move,
  shapes,
  moving,
}: {
  frame: SceneFrame;
  move: Move;
  shapes: readonly Shape[];
  moving: boolean;
}) {
  const run = useLoop(RUN[move.kind], moving);
  // About its point: moved there and back, as a transform's origin is the view's middle.
  const [dx, dy] = [move.x - width / 2, move.y - height / 2];
  const transform: Transform = moving
    ? [
        { translateX: dx },
        { translateY: dy },
        ...(moveOf(move, run, s) as object[]),
        { translateX: -dx },
        { translateY: -dy },
      ]
    : [];
  return (
    // As large as its drawing, never as the picture around it, or that middle would be another.
    <Animated.View style={[styles.layer, { width, height, transform }]}>
      <Drawing width={width} height={height} shapes={shapes} />
    </Animated.View>
  );
}

/** One thing of the picture: what stands still is drawn once, and what moves is a layer of its own. */
export const Layers = memo(function Layers({
  frame,
  shapes,
  moving,
}: {
  frame: SceneFrame;
  shapes: readonly Shape[];
  /** Nothing moves with Reduce Motion on or while another page is in front. */
  moving: boolean;
}) {
  const layers = useMemo(() => layersOf(shapes), [shapes]);
  return layers.map(({ move, shapes: drawn }, i) =>
    move ? (
      <MovingLayer key={i} frame={frame} move={move} shapes={drawn} moving={moving} />
    ) : (
      <View key={i} style={styles.layer}>
        <Drawing width={frame.width} height={frame.height} shapes={drawn} />
      </View>
    ),
  );
});

const styles = StyleSheet.create({ layer: { position: "absolute", left: 0, top: 0 } });
