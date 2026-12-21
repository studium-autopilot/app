import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { mix } from "../tokens/colour";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE, TYPE } from "../tokens/theme";
import { useScrub } from "./useScrub";
import { useTheme } from "../tokens/useTheme";

const GAP = 3;
const MIN_CELL = 11;
const MAX_CELL = 18;
/** Share of the colour per shade 1–4 on the card; 0 is the empty surface. */
const SHADES = [0, 0.22, 0.45, 0.7, 1];
const ROW_LABELS: readonly (string | null)[] = ["Mo", null, "Mi", null, "Fr", null, null];

export interface DayHeatmapProps {
  title: string;
  /** One value per day, today last. */
  values: readonly number[];
  /** Today's weekday, 1 = Monday. */
  weekday: number;
  color: string;
  /** Shade 0–4 of a value (`heatLevel`). */
  level(value: number, max: number): number;
  /** Which entry of `values` a cell shows (`heatmapDay`). */
  dayOf(weeks: number, column: number, row: number): number | null;
  describe(index: number): string;
  /** The line without a pick, for the weeks the grid shows (it names them, so the label matches the grid). */
  summary(weeks: number): string;
}

/**
 * A day per cell, weeks as columns from Monday to Sunday, this week on the right (how regularly cards were learned, the way a
 * contribution calendar shows it). As many weeks as fit the width; shades of one colour by the share of the busiest day, named by
 * a key under the grid ("wenig … viel"; review 11.11.: the shades had none). Today has the "jetzt" ring until a cell is picked by
 * touch; then the ring moves there and the line above says that day.
 */
export function DayHeatmap({ title, values, weekday, color, level, dayOf, describe, summary }: DayHeatmapProps) {
  const theme = useTheme();
  const { colors } = theme;
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const labels = Math.round(22 * Math.min(1.6, Math.max(1, fontScale)));
  const room = Math.max(0, width - labels);
  const weeks = Math.max(1, Math.min(Math.ceil(values.length / 7), Math.floor((room + GAP) / (MIN_CELL + GAP))));
  const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor((room + GAP) / weeks) - GAP));
  const scrub = useScrub(weeks, null, 7);
  const picked = scrub.index === null ? null : dayOf(weeks, Math.floor(scrub.index / 7), scrub.index % 7);
  const ringed = picked ?? values.length - 1;
  const max = Math.max(0, ...values.slice(-weeks * 7));
  const readout = picked === null ? summary(weeks) : describe(picked);
  const fill = (value: number) => {
    const shade = level(value, max);
    return shade ? mix(color, colors.card, SHADES[shade]!) : colors.surface2;
  };
  return (
    <View style={styles.stack} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.head}>
        <Txt variant="label" tone="muted">
          {title}
        </Txt>
        <Txt variant="meta" tone="text" tabular style={styles.readout}>
          {readout}
        </Txt>
      </View>
      {width > 0 ? (
        <View style={styles.body}>
          <View style={{ width: labels }}>
            {ROW_LABELS.map((label, row) => (
              <View key={row} style={[styles.rowLabel, { height: cell, marginBottom: row < 6 ? GAP : 0 }]}>
                {/* Not `fit`: in a cell's 11–13 pt on a phone it shrank the weekday to nothing. */}
                {label ? (
                  <Txt variant="small" tone="muted" numberOfLines={1} style={styles.weekday}>
                    {label}
                  </Txt>
                ) : null}
              </View>
            ))}
          </View>
          <View
            {...scrub.handlers}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`${title}: ${readout}`}
            // Cells count down the weeks, Monday to Sunday, so the next cell is the next day.
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(e) => {
              const from = scrub.index ?? (weeks - 1) * 7 + weekday - 1;
              const to = from + (e.nativeEvent.actionName === "increment" ? 1 : -1);
              if (dayOf(weeks, Math.floor(to / 7), to % 7) !== null) scrub.pick(to);
            }}
            style={{ width: weeks * (cell + GAP) - GAP, height: 7 * (cell + GAP) - GAP }}
          >
            <View style={styles.grid} pointerEvents="none">
              {Array.from({ length: weeks }, (_, column) => (
                <View key={column} style={styles.column}>
                  {Array.from({ length: 7 }, (_, row) => {
                    const index = dayOf(weeks, column, row);
                    return (
                      <View
                        key={row}
                        style={[
                          { width: cell, height: cell, borderRadius: Math.min(RADIUS.chip, cell / 4) },
                          index === null ? null : { backgroundColor: fill(values[index] ?? 0) },
                          index !== null && index === ringed ? [styles.ring, { borderColor: colors.accentText }] : null,
                        ]}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : null}
      {width > 0 ? (
        <View
          style={[styles.key, { marginLeft: labels }]}
          accessible
          accessibilityLabel="Farbe: wenig bis viel gelernt"
        >
          <Txt variant="small" tone="muted">
            wenig
          </Txt>
          {[1, 2, 3, 4].map((shade) => (
            <View key={shade} style={[styles.keyCell, { backgroundColor: mix(color, colors.card, SHADES[shade]!) }]} />
          ))}
          <Txt variant="small" tone="muted">
            viel
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.xs },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.s },
  readout: { flexGrow: 1, flexShrink: 1, textAlign: "right" },
  body: { flexDirection: "row" },
  rowLabel: { justifyContent: "center", overflow: "visible" },
  weekday: { fontSize: TYPE.caps, lineHeight: 14 },
  key: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, marginTop: 2 },
  keyCell: { width: 10, height: 10, borderRadius: RADIUS.mark },
  grid: { flexDirection: "row", gap: GAP },
  column: { gap: GAP },
  ring: { borderWidth: 2 },
});
