import type { IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { dayOfMonth, weekdayShort } from "../text/format";
import { Txt } from "../primitives/Text";
import { mix } from "../tokens/colour";
import { enclosing } from "../tokens/radius";
import { RIVER } from "../tokens/riverPalette";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";
import { BOX_INSET } from "./weekPlacement";

/** The dot on the line that says what time it is. */
const DOT = 12;

export interface DaysProps {
  days: readonly IsoDate[];
  today: IsoDate;
}

/** The days over their columns: today's in bold, those gone by a step back. A week gone by was opened to be read: it stays as it is. */
export function DayNames({ days, today, axis }: DaysProps & { axis: number }) {
  const here = days.includes(today);
  return (
    <View style={[styles.names, { marginLeft: axis }]}>
      {days.map((day) => (
        <View key={day} style={styles.name}>
          <Txt
            variant="label"
            tone={here && day < today ? "muted" : "text"}
            tabular
            numberOfLines={1}
            style={day === today ? styles.today : null}
          >
            {`${weekdayShort(day)} ${dayOfMonth(day)}.`}
          </Txt>
        </View>
      ))}
    </View>
  );
}

/** Today's column in lamplight, one band from the day's name down to the last hour. */
export function TodayBand({ days, today, axis, columnWidth }: DaysProps & { axis: number; columnWidth: number }) {
  const { colors, scheme } = useTheme();
  const column = days.indexOf(today);
  if (column < 0 || columnWidth <= 0) return null;
  return (
    <View
      style={[
        styles.band,
        {
          left: axis + column * columnWidth,
          width: columnWidth,
          backgroundColor: mix(RIVER.tower, colors.card, scheme === "dark" ? 0.14 : 0.26),
        },
      ]}
    />
  );
}

/** The time of day in today's column: its line lies behind the sessions, so it crosses none of their words. */
export function NowLine({ left, width, y }: { left: number; width: number; y: number }) {
  return <View style={[styles.line, { left, width, top: y - 1, backgroundColor: RIVER.deadline }]} />;
}

/** The line's beginning, over the sessions: during one only the dot shows. */
export function NowDot({ left, y }: { left: number; y: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.dot,
        { left: left - DOT / 2, top: y - DOT / 2, backgroundColor: RIVER.deadline, borderColor: colors.card },
      ]}
    />
  );
}

/** A day of the week shown without a session of its own. */
export function FreeDay({ left, width }: { left: number; width: number }) {
  return (
    <View style={[styles.free, { left, width }]}>
      <Txt variant="meta" tone="muted" center>
        frei
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  names: { flexDirection: "row", marginBottom: 2 },
  name: { flex: 1, alignItems: "center", paddingVertical: SPACE.xs },
  today: { fontWeight: "700" },
  // Concentric with the boxes it holds.
  band: { position: "absolute", top: 0, bottom: 0, borderRadius: enclosing(RADIUS.box, BOX_INSET) },
  line: { position: "absolute", height: 2 },
  dot: {
    position: "absolute",
    width: DOT,
    height: DOT,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    pointerEvents: "none",
  },
  free: { position: "absolute", top: SPACE.l },
});
