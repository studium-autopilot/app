import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { linePieces, lineSpots } from "./lineShape";
import { useScrub } from "./useScrub";

const THICKNESS = 2;
const DOT = 7;
const PICKED_DOT = 11;

export interface LineChartProps {
  title: string;
  /** At least one, oldest first. */
  values: readonly number[];
  color: string;
  /** The readout for a picked point, and for none. */
  describe(index: number): string;
  summary: string;
  /** The value at a line of the scale. */
  scale(value: number): string;
  /** Under the first and the last point. */
  ends: readonly [string, string];
  height?: number;
}

/**
 * How a measured value goes, a dot per time it was recorded, evenly apart. A tap or a drag picks a dot, as in `DayBars`: it grows
 * and the line above says it. The scale runs between the least and the largest value, both written at the left.
 */
export function LineChart({ title, values, color, describe, summary, scale, ends, height = 120 }: LineChartProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const scrub = useScrub(values.length);
  const picked = scrub.index;
  const readout = picked === null ? summary : describe(picked);
  const least = Math.min(...values);
  const largest = Math.max(...values);
  const spots = width > 0 ? lineSpots(values, width, height) : [];
  const step = (by: number) => scrub.pick(Math.max(0, Math.min(values.length - 1, (picked ?? values.length - 1) + by)));
  return (
    <View style={styles.stack}>
      <View style={styles.head}>
        <Txt variant="label" tone="muted">
          {title}
        </Txt>
        <Txt variant="meta" tone="text" tabular style={styles.readout}>
          {readout}
        </Txt>
      </View>
      <View style={styles.chart}>
        <View style={styles.scale}>
          <Txt variant="small" tone="muted" tabular>
            {scale(largest)}
          </Txt>
          {largest !== least ? (
            <Txt variant="small" tone="muted" tabular>
              {scale(least)}
            </Txt>
          ) : null}
        </View>
        <View style={styles.grow}>
          <View
            {...scrub.handlers}
            style={styles.touch}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`${title}: ${readout}`}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
          >
            <View
              pointerEvents="none"
              style={[styles.plot, { height, borderColor: colors.border }]}
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            >
              {linePieces(spots, THICKNESS).map(({ angle, ...place }, i) => (
                <View
                  key={`line-${i}`}
                  style={[styles.piece, place, { backgroundColor: color, transform: [{ rotate: `${angle}deg` }] }]}
                />
              ))}
              {spots.map((spot, i) => {
                const size = i === picked ? PICKED_DOT : DOT;
                return (
                  <View
                    key={i}
                    style={[
                      styles.dot,
                      {
                        width: size,
                        height: size,
                        left: spot.x - size / 2,
                        top: spot.y - size / 2,
                        backgroundColor: i === picked ? colors.accentText : color,
                        borderColor: colors.card,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </View>
          <View style={styles.ends}>
            <Txt variant="small" tone="muted">
              {ends[0]}
            </Txt>
            {values.length > 1 ? (
              <Txt variant="small" tone="muted">
                {ends[1]}
              </Txt>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.s },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.s },
  readout: { flexGrow: 1, flexShrink: 1, textAlign: "right" },
  chart: { flexDirection: "row", gap: SPACE.s },
  grow: { flex: 1, gap: SPACE.xs },
  // Half a text line above and below the plot, so the scale's values stand on its two lines.
  touch: { paddingVertical: 8 },
  scale: { justifyContent: "space-between", alignItems: "flex-end", marginBottom: 20 },
  plot: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  piece: { position: "absolute", height: THICKNESS },
  dot: { position: "absolute", borderRadius: RADIUS.pill, borderWidth: 1 },
  ends: { flexDirection: "row", justifyContent: "space-between" },
});
