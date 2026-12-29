import { useId, useMemo, type ReactNode } from "react";
import { Animated, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { textScale, Txt } from "../../../ui";
import { layersOf, type Label, type Move, type SceneFrame, type Shape } from "./drawing";
import { SmallSky } from "./SmallSky";
import { swing, useLoop } from "./useLoop";
import type { SkyNow } from "./useSky";

/** Three blows of the mallet, then a rest: a share of the loop and the arm's angle. */
const BLOWS = [0, 1, 2].flatMap((blow) => [
  [blow * 0.13, 0],
  [blow * 0.13 + 0.055, -32],
  [blow * 0.13 + 0.07, 9],
  [blow * 0.13 + 0.11, 0],
]);

type Transform = Exclude<Animated.WithAnimatedValue<ViewStyle["transform"]>, string | undefined>;

/** How each kind of thing moves; nothing does while `moving` is false. */
function useMoves(moving: boolean, s: number) {
  const wind = useLoop(5200, moving);
  const work = useLoop(9000, moving);
  const gust = useLoop(2600, moving);
  const drift = useLoop(19_000, moving);
  return ({ kind, mirrored }: Move): Transform => {
    switch (kind) {
      case "rope":
        return [{ rotate: swing(wind, -2.4, 2.4, "deg") }];
      case "flag":
        return [{ skewY: swing(gust, -2, 4, "deg") }, { scaleX: swing(gust, 1, 0.9) }];
      case "pen":
        return [{ rotate: swing(gust, -2, 1.6, "deg") }];
      case "steam":
        return [{ translateY: swing(wind, 0.8 * s, -1.6 * s) }, { scaleX: swing(wind, 0.8, 1.15) }];
      case "breath":
        return [{ scaleY: swing(wind, 1, 1.05) }];
      case "birds":
        return [{ translateX: swing(drift, 0, 22 * s) }, { translateY: swing(drift, 0, -6 * s) }];
      case "arm":
        return [
          {
            rotate: work.interpolate({
              inputRange: [...BLOWS.map(([at = 0]) => at), 1],
              outputRange: [...BLOWS.map(([, angle = 0]) => `${mirrored ? -angle : angle}deg`), "0deg"],
            }),
          },
        ];
    }
  };
}

/** Paths in one drawing of the picture's size. */
export function Drawing({ width, height, shapes }: { width: number; height: number; shapes: readonly Shape[] }) {
  return (
    <Svg width={width} height={height}>
      {shapes.map((shape) => (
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
      ))}
    </Svg>
  );
}

/** A word drawn on something in the picture: neither grows with the text size. */
function Word({ label: { text, x, y, ink, size }, s }: { label: Label; s: number }) {
  const { fontScale } = useWindowDimensions();
  const fontSize = (size * s) / textScale("label", fontScale);
  return (
    <View style={[styles.word, { left: x - 40 * s, width: 80 * s, top: y - 8 * s, height: 16 * s }]}>
      <Txt
        variant="label"
        tabular
        hyphens={false}
        numberOfLines={1}
        style={{ color: ink, fontSize, lineHeight: fontSize * 1.3 }}
      >
        {text}
      </Txt>
    </View>
  );
}

export interface SmallSceneProps {
  frame: SceneFrame;
  sky: SkyNow;
  /** Where the sun or the moon and the cloud stand. */
  orb: { x: number; y: number } | null;
  cloud: { x: number; y: number };
  /** How far the words reach where they are longer than on the other cards: no star behind them. */
  words?: number;
  shapes: readonly Shape[];
  labels?: readonly Label[];
  /** Nothing moves with Reduce Motion on or while another page is in front. */
  moving: boolean;
  /** What moves on its own over the drawing. */
  children?: ReactNode;
}

/** A small card's picture under its sky: what stands still is drawn once, and what moves is a layer of its own. */
export function SmallScene({ frame, sky, orb, cloud, words, shapes, labels = [], moving, children }: SmallSceneProps) {
  const { width, height, s } = frame;
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const layers = useMemo(() => layersOf(shapes), [shapes]);
  const moves = useMoves(moving, s);
  return (
    <View style={[{ width, height }, styles.scene]}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <SmallSky id={id} frame={frame} sky={sky} orb={orb} cloud={cloud} words={words} />
      </Svg>
      {layers.map(({ move, shapes: drawn }, i) => {
        // About its point: moved there and back, as a transform's origin is the view's middle.
        const [dx, dy] = move ? [move.x - width / 2, move.y - height / 2] : [0, 0];
        const transform: Transform =
          move && moving
            ? [
                { translateX: dx },
                { translateY: dy },
                ...(moves(move) as object[]),
                { translateX: -dx },
                { translateY: -dy },
              ]
            : [];
        return (
          <Animated.View key={i} style={[StyleSheet.absoluteFill, { transform }]}>
            <Drawing width={width} height={height} shapes={drawn} />
          </Animated.View>
        );
      })}
      {labels.map((label) => (
        <Word key={label.key} label={label} s={s} />
      ))}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { overflow: "hidden", pointerEvents: "none" },
  word: { position: "absolute", alignItems: "center", justifyContent: "center" },
});
