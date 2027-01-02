import { useEffect, useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { useSharedValue } from "react-native-reanimated";
import { useTheme } from "../../../../ui";
import { Bird } from "../parts/Bird";
import { ProgrammeList } from "../pages/ProgrammeList";
import { fly } from "../world/flights";
import { townHigh } from "../world/scenery";
import { shotOf } from "../world/shots";
import { useWorld } from "../world/useWorld";
import { OwnWeek } from "./OwnWeek";
import { placeOf, type Scene, type SceneInput } from "./scene";
import { Stills } from "./Stills";
import { useFade } from "./useFade";

/** The pictures are a Wednesday's: the road lies in the middle. */
const MIDDLE = 2;

/**
 * Pictures of the road, for a computer that can't draw it smoothly. Only the mark moves, by the same camera as over the road.
 * `on`: they are what the student sees.
 */
export function usePictures(input: SceneInput, on: boolean): Scene {
  const { frame, still, step, reading, lift, spoken, list, own, foot, signed, onLanded } = input;
  const arriving = on && input.arriving;
  const { colors } = useTheme();
  const ending = useFade({ on: arriving, still, signed, onLanded });
  // One picture for the sign-in, whether the university can be reached or not: the mark flies over that one.
  const place = placeOf({ step, reading, away: false });
  const [begins] = useState(() => shotOf("start", frame, { today: MIDDLE, lane: 0, words: 0 }).cam);
  const world = useWorld(begins);
  const past = useSharedValue(0);
  useEffect(() => {
    if (on && place) fly(world, shotOf(place, frame, { today: MIDDLE, lane: 0, words: 0 }), still);
  }, [on, place, frame, still, world]);
  return {
    view: (
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, ending.page]}>
        <Stills of={step === "start" || step === "login" ? step : null} />
        <Bird
          frame={frame}
          world={world}
          away={past}
          lift={lift}
          errand={reading ? "town" : step === "start" || step === "login" ? "ahead" : "past"}
          words={spoken}
          roofs={townHigh(frame) * 0.66}
          hidden={frame.large}
          still={still}
          flies
          onDrawn={() => undefined}
        />
      </Animated.View>
    ),
    hand: arriving ? <Pressable accessible={false} onPress={ending.skip} style={StyleSheet.absoluteFill} /> : null,
    rows: (
      // As a property: in the browser Animated drops it from a style, and the layer then takes every click meant for what is under it.
      <Animated.View style={[StyleSheet.absoluteFill, ending.page]} pointerEvents="box-none">
        <ProgrammeList list={list} frame={frame} still={still} />
        <OwnWeek own={own} finished={ending.week} frame={frame} still={still} foot={foot} />
      </Animated.View>
    ),
    travelled: null,
    said: ending.said,
  };
}
