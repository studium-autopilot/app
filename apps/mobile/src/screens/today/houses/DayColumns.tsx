import type { IsoDate, WeekGrid } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { mix, RIVER, SPACE, Txt, useTheme, type GridPlace } from "../../../ui";
import { frontOf } from "./houseShapes";
import { isFree, plotOf } from "./weekDays";

/** The sun on the line that says what time it is. */
const SUN = 14;

interface ColumnsProps {
  grid: WeekGrid;
  today: IsoDate;
  place: GridPlace;
}

/** Behind the sessions: each day's column in a breath of its house's colour, today's in lamplight. */
export function ColumnTints({ grid, today, place }: ColumnsProps) {
  const { colors, scheme } = useTheme();
  const dark = scheme === "dark";
  const columns = { start: place.axis, width: place.columnWidth };
  return grid.days.map((day, i) => {
    const { x, width } = plotOf(columns, i);
    const backgroundColor =
      day === today
        ? mix(RIVER.tower, colors.card, dark ? 0.13 : 0.24)
        : mix(frontOf(i), colors.card, dark ? 0.04 : 0.09);
    return (
      <View key={day} style={[styles.column, { left: x, width, height: place.bottom + SPACE.s, backgroundColor }]} />
    );
  });
}

/** Over them: a veil on the days gone by, "frei" where a day has no session, and the time of day. */
export function ColumnMarks({ grid, today, place, minute }: ColumnsProps & { minute: number }) {
  const { colors } = useTheme();
  const columns = { start: place.axis, width: place.columnWidth };
  // In a week gone by everything is past: it was opened to be read.
  const here = grid.days.includes(today);
  return grid.days.map((day, i) => {
    const { x, width } = plotOf(columns, i);
    const now = day === today && minute >= grid.startMinute && minute <= grid.endMinute ? place.y(minute) : null;
    return (
      <View key={day} style={[styles.marks, { left: x, width, height: place.bottom + SPACE.s }]}>
        {here && day < today ? <View style={[styles.veil, { backgroundColor: colors.card }]} /> : null}
        {isFree(grid, day) ? (
          <Txt variant="meta" tone="muted" center style={styles.free}>
            frei
          </Txt>
        ) : null}
        {now === null ? null : (
          <>
            <View style={[styles.time, { top: now + SPACE.s - 1, backgroundColor: colors.text }]} />
            <View
              style={[
                styles.sun,
                { top: now + SPACE.s - SUN / 2, backgroundColor: RIVER.tower, borderColor: colors.card },
              ]}
            />
          </>
        )}
      </View>
    );
  });
}

const styles = StyleSheet.create({
  // From the houses' fronts down: the grid begins `SPACE.s` under them.
  column: { position: "absolute", top: -SPACE.s },
  marks: { position: "absolute", top: -SPACE.s, pointerEvents: "none" },
  veil: { ...StyleSheet.absoluteFill, opacity: 0.18 },
  free: { marginTop: SPACE.xl },
  time: { position: "absolute", left: 0, right: 0, height: 2, opacity: 0.3 },
  sun: { position: "absolute", left: -SUN / 2, width: SUN, height: SUN, borderRadius: SUN / 2, borderWidth: 2 },
});
