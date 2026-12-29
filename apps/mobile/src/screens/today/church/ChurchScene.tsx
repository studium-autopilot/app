import { useId, useMemo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { SkyNow } from "../scene/useSky";
import { swing, useLoop } from "../scene/useLoop";
import { backdropShapes } from "./backdrop";
import { layersOf, type ChurchFacts, type ChurchFrame, type Move } from "./churchFrame";
import { ChurchSky } from "./ChurchSky";
import { churchShapes } from "./churchShapes";
import { FallingStones } from "./FallingStones";
import type { Stone } from "./stones";

/** Three blows of the mallet, then a rest: a share of the loop and the arm's angle. */
const BLOWS = [0, 1, 2].flatMap((blow) => [
  [blow * 0.13, 0],
  [blow * 0.13 + 0.055, -32],
  [blow * 0.13 + 0.07, 9],
  [blow * 0.13 + 0.11, 0],
]);

export interface ChurchSceneProps extends ChurchFacts {
  frame: ChurchFrame;
  sky: SkyNow;
  /** New stones on their way down to the wall. */
  falling: readonly Stone[];
  onLanded: () => void;
  /** Nothing moves with Reduce Motion on or while another page is in front. */
  moving: boolean;
}

/** The picture: what stands still is drawn once; the load on its rope, the mason's arm and new stones move over it. */
export function ChurchScene({ frame, sky, laid, waiting, minute, falling, onLanded, moving }: ChurchSceneProps) {
  const { width, height } = frame;
  const { light } = sky;
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const layers = useMemo(
    () => layersOf([...backdropShapes(frame, light), ...churchShapes(frame, light, { laid, waiting, minute })]),
    [frame, light, laid, waiting, minute],
  );
  const wind = useLoop(5200, moving);
  const work = useLoop(9000, moving);
  const turn = ({ kind, mirrored }: Move) => {
    if (!moving) return "0deg";
    if (kind === "rope") return swing(wind, -2.4, 2.4, "deg");
    return work.interpolate({
      inputRange: [...BLOWS.map(([at = 0]) => at), 1],
      outputRange: [...BLOWS.map(([, angle = 0]) => `${mirrored ? -angle : angle}deg`), "0deg"],
    });
  };
  const size = { width, height };
  return (
    <View style={[size, styles.scene]}>
      <Svg {...size} style={StyleSheet.absoluteFill}>
        <ChurchSky id={id} frame={frame} sky={sky} />
      </Svg>
      {layers.map(({ move, shapes }, i) => {
        const drawing = (
          <Svg {...size}>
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
        if (!move)
          return (
            <View key={i} style={StyleSheet.absoluteFill}>
              {drawing}
            </View>
          );
        // Turned around its point: moved there and back, as a transform's origin is the view's middle.
        const [dx, dy] = [move.x - width / 2, move.y - height / 2];
        return (
          <Animated.View
            key={i}
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  { translateX: dx },
                  { translateY: dy },
                  { rotate: turn(move) },
                  { translateX: -dx },
                  { translateY: -dy },
                ],
              },
            ]}
          >
            {drawing}
          </Animated.View>
        );
      })}
      {falling.length ? (
        <FallingStones
          key={`${laid}+${falling.length}`}
          frame={frame}
          light={light}
          stones={falling}
          onLanded={onLanded}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ scene: { overflow: "hidden", pointerEvents: "none" } });
