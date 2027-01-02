import type { IsoDate } from "@studium-autopilot/core";
import { useIsFocused } from "expo-router/react-navigation";
import { Animated, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { dayMonth, grownWidth, RIVER, textLine, Txt, TYPE, useReduceMotion, useTheme, weekdayShort } from "../../ui";
import { readable } from "../today/scene/light";
import { swing, useLoop } from "../today/scene/useLoop";
import { clothOf, clothText, flagShape, POLE } from "./flagShape";

/** The flag's width at the default text size. */
const WIDTH = 50;
/** So often the next date's flag waves when the page opens: for ever, it would keep the screen drawing while the student reads. */
const WAVES = 4;
/** What the pole stands out under the cloth. */
const FOOT = 7;

/**
 * A row's day on a flag as it stands in the river: a pennant for a deadline, a swallowtail for an exam, a banner for anything
 * else, tinted in the kind's `color`. The `next` date's flag flies in its full colour, as the river's does.
 */
export function FlagDate({ date, kind, color, next }: { date: IsoDate; kind: string; color: string; next?: boolean }) {
  const theme = useTheme();
  const { colors, scheme } = theme;
  const { fontScale } = useWindowDimensions();
  const focused = useIsFocused();
  const still = useReduceMotion();
  const wind = useLoop(2600, focused && !still && next === true, WAVES);
  const width = grownWidth(WIDTH, fontScale);
  const height = Math.round(2 * textLine("small", fontScale) * LINES + 4);
  const full = kind === "deadline" ? RIVER.deadline : kind === "exam" ? RIVER.exam : color;
  const soft = theme.tint(color, "soft", colors.card);
  const { ground: fill, ink } = next ? readable(full) : { ground: soft, ink: theme.ink(color, soft) };
  const frame = next ? null : theme.softFrame(color);
  const line = { color: ink, fontSize: TYPE.caps, lineHeight: LINE };
  return (
    <View style={{ width, height: POLE + height + FOOT }} accessible={false}>
      <Svg width={width} height={POLE + height + FOOT} style={styles.layer}>
        <Path
          d={`M${POLE - 1} ${POLE}V${POLE + height + FOOT - 1}`}
          stroke={scheme === "dark" ? RIVER.ironNight : RIVER.iron}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <Circle cx={POLE - 1} cy={2} r={2} fill={RIVER.pole} />
      </Svg>
      <Animated.View style={[styles.cloth, { transform: [{ skewY: swing(wind, 0, 2.5, "deg") }] }]}>
        <Svg width={width} height={POLE + height + 1} style={styles.layer}>
          <Path
            d={clothOf(flagShape(kind), width - 1, height)}
            fill={fill}
            stroke={frame ?? fill}
            strokeWidth={1}
            strokeLinejoin="round"
          />
        </Svg>
        <View style={[styles.words, { width: clothText(width), height }]}>
          <Txt variant="small" style={line}>
            {weekdayShort(date)}
          </Txt>
          <Txt variant="label" tabular style={line}>
            {dayMonth(date)}
          </Txt>
        </View>
      </Animated.View>
    </View>
  );
}

/** The date's lines, as a dense row's block sets them, and their share of the usual small line. */
const LINE = 14;
const LINES = LINE / 16;

const styles = StyleSheet.create({
  layer: { position: "absolute", left: 0, top: 0 },
  // The wind moves it from the pole.
  cloth: { transformOrigin: "left center" },
  words: { marginLeft: POLE, marginTop: POLE, alignItems: "center", justifyContent: "center" },
});
