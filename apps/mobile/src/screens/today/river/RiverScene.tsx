import type { IsoDate } from "@studium-autopilot/core";
import { useId } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg from "react-native-svg";
import { RisingLanterns, Snowfall } from "./Air";
import { Land } from "./art/Land";
import { Flag, Pole, WrittenLantern } from "./art/Marks";
import { Clouds, Sky } from "./art/Sky";
import { flagsOf } from "./flags";
import type { Frame } from "./frame";
import type { Light } from "../scene/light";
import { FlyingCloth, MovingBoat, Ripples } from "./Movers";
import type { River } from "./riverModel";
import type { Sun } from "../scene/sun";
import { swing, useLoop } from "../scene/useLoop";

export interface RiverSceneProps {
  river: River;
  frame: Frame;
  light: Light;
  sun: Sun;
  /** The moon's age (`moonPhase`). */
  moon: number;
  /** Minutes after midnight, for the church clock. */
  minute: number;
  /** The day the boat is at: today, or the one the student looks at. */
  shown: IsoDate;
  /** Every exam is written and the lectures are over. */
  done: boolean;
  /** Nothing moves with Reduce Motion on or while another page is in front. */
  moving: boolean;
  /** The boat glides to its place instead of standing there at once. */
  glide: boolean;
}

/** The picture: what stands still is drawn once, and only the boat, the clouds, the water's lights, a flag and the snow move. */
export function RiverScene({ river, frame, light, sun, moon, minute, shown, done, moving, glide }: RiverSceneProps) {
  const { width, height, s, lane } = frame;
  const at = Math.max(
    0,
    river.weeks.findLastIndex((week) => week.monday <= shown),
  );
  const week = river.weeks[at];
  const month = week?.month ?? 1;
  const winter = month === 12 || month <= 2;
  const pause = week?.kind === "break";
  const drift = useLoop(90_000, moving);
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const flags = flagsOf(river, frame, week?.monday ?? shown);
  const flying = flags.find((flag) => flag.next);
  const size = { width, height };
  return (
    <View style={[size, styles.scene]}>
      <Svg {...size} style={StyleSheet.absoluteFill}>
        <Sky id={id} frame={frame} light={light} sun={sun} moon={moon} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: swing(drift, -10 * s, 16 * s) }] }]}>
        <Svg {...size}>
          <Clouds frame={frame} light={light} />
        </Svg>
      </Animated.View>
      <Svg {...size} style={StyleSheet.absoluteFill}>
        <Land id={id} river={river} frame={frame} light={light} at={at} minute={minute} />
      </Svg>
      <Ripples frame={frame} light={light} moving={moving} />
      <Svg {...size} style={StyleSheet.absoluteFill}>
        {river.written.map((date) => (
          <WrittenLantern key={date} x={frame.x(date)} y={lane - 7 * s} s={s} light={light} />
        ))}
        {flags.map((flag) =>
          flag.next ? (
            <Pole key={flag.id} x={flag.x} y={flag.y} k={flag.k} s={s} light={light} afloat={flag.afloat} />
          ) : (
            <Flag
              key={flag.id}
              kind={flag.kind}
              x={flag.x}
              y={flag.y}
              k={flag.k}
              rise={flag.rise}
              s={s}
              light={light}
              afloat={flag.afloat}
            />
          ),
        )}
      </Svg>
      {flying ? <FlyingCloth frame={frame} kind={flying.kind} x={flying.x} y={flying.y} moving={moving} /> : null}
      <MovingBoat
        frame={frame}
        light={light}
        x={Math.max(46 * s, frame.x(shown))}
        moving={moving}
        moored={pause}
        cold={month >= 11 || month <= 3}
        snowed={pause && winter}
        glide={glide}
      />
      {pause && winter ? <Snowfall frame={frame} moving={moving} /> : null}
      {done ? <RisingLanterns frame={frame} moving={moving} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ scene: { overflow: "hidden", pointerEvents: "none" } });
