import { StyleSheet, View } from "react-native";
import { useTheme } from "../tokens/useTheme";
import { RADIUS } from "../tokens/radius";

export interface RangeBarProps {
  /** Done so far (earned ECTS). */
  done: number;
  /** Everything in the plan, done included; drawn lighter beyond `done`. */
  planned: number;
  /** What the rules ask for: a band from `min` to `max` with a tick at `min` (one tick where both are equal). */
  min: number;
  max: number;
  /** The value at the right end; at least `max` and `planned`. */
  scale?: number;
  /** Outside the range: the fill turns `warn`. */
  warn?: boolean;
  height?: number;
}

/**
 * A bar measured against a required range: done solid; planned as an outline only, so a plan with nothing done never reads as
 * a full bar (Philip's iPhone, 11.11.); the range as a band on the track with a tick where it starts. Used for ECTS, the blocks
 * of the regulations and the areas (Schwerpunkte, "15–30 ECTS je Bereich"). Callers say the planned number in words.
 */
export function RangeBar({ done, planned, min, max, scale, warn, height = 10 }: RangeBarProps) {
  const { colors } = useTheme();
  const end = Math.max(scale ?? 0, max, planned, done, 1);
  const at = (value: number) => `${(Math.max(0, Math.min(end, value)) / end) * 100}%` as const;
  const fill = warn ? colors.warnBar : colors.progress;
  // A line takes the amber that writes: light's bar amber is too light for a dashed outline over the band.
  const outline = warn ? colors.warn : colors.progress;
  return (
    <View
      style={[
        styles.track,
        { height, borderRadius: height / 2, backgroundColor: colors.track, borderColor: colors.trackBorder },
      ]}
    >
      {max > min ? (
        <View style={[styles.layer, { left: at(min), width: at(max - min), backgroundColor: colors.trackBorder }]} />
      ) : null}
      {planned > done ? (
        <View style={[styles.layer, styles.round, styles.outline, { width: at(planned), borderColor: outline }]} />
      ) : null}
      <View style={[styles.layer, styles.round, { width: at(done), backgroundColor: fill }]} />
      {min > 0 && min < end ? <View style={[styles.tick, { left: at(min), backgroundColor: colors.muted }]} /> : null}
      {max < end ? <View style={[styles.tick, { left: at(max), backgroundColor: colors.muted }]} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: "hidden", borderWidth: StyleSheet.hairlineWidth },
  layer: { position: "absolute", left: 0, top: 0, bottom: 0 },
  round: { borderRadius: RADIUS.pill },
  outline: { borderWidth: 1.5, borderStyle: "dashed" },
  tick: { position: "absolute", top: 0, bottom: 0, width: 1.5, marginLeft: -0.75 },
});
