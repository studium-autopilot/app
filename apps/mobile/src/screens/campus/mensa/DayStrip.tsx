import { mondayOf, type IsoDate } from "@studium-autopilot/core";
import type { MealDay } from "@studium-autopilot/uni";
import * as Haptics from "expo-haptics";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import {
  dayOfMonth,
  LINE_GAP,
  monthShort,
  PRESSED_OPACITY,
  RADIUS,
  SelectionRing,
  SPACE,
  Txt,
  useLayout,
  useTheme,
  weekdayShort,
} from "../../../ui";
import { dayOptionLabel } from "./mensaText";

/** The days a phone's row holds, and the part of the next one that shows there is more. */
const PER_ROW = 5;
const PEEK = 0.4;
/** The narrowest day that names its dishes: an iPad's in portrait broke "Zwiebelschmelz-/e" and stood twelve lines high. */
const DISHES_MIN = 160;

/**
 * The plan's days, each one tap away, as the Studierendenwerk's page has them: weekday and date, and where a day has the room
 * (`DISHES_MIN`, an iPad in landscape) its dishes too, so the week reads at a glance. A gap parts two weeks. The row scrolls where
 * the days don't fit.
 */
export function DayStrip({
  days,
  value,
  today,
  onChange,
}: {
  days: readonly MealDay[];
  value: IsoDate;
  today: IsoDate;
  onChange: (date: IsoDate) => void;
}) {
  const { width, margin, regular, largeText } = useLayout();
  const room = width - 2 * margin;
  const perRow = largeText ? Math.ceil(PER_ROW / 2) : PER_ROW;
  const fits = days.length <= perRow;
  const across = fits ? Math.max(days.length, regular ? 3 : perRow) : perRow + PEEK;
  const weeks = fits ? days.filter((day, i) => newWeek(days, i)).length : 0;
  const cell = Math.floor((room - SPACE.s * (Math.ceil(across) - 1) - WEEK_GAP * weeks) / across);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      scrollEnabled={!fits}
      style={{ marginHorizontal: -margin }}
      contentContainerStyle={[styles.row, { paddingHorizontal: margin }]}
      accessibilityRole="tablist"
    >
      {days.map((day, index) => (
        <DayCell
          key={day.date}
          day={day}
          today={today}
          width={cell}
          dishes={cell >= DISHES_MIN}
          apart={newWeek(days, index)}
          selected={day.date === value}
          onPress={() => {
            if (day.date === value) return;
            void Haptics.selectionAsync();
            onChange(day.date);
          }}
        />
      ))}
    </ScrollView>
  );
}

const newWeek = (days: readonly MealDay[], index: number): boolean => {
  const [before, day] = [days[index - 1], days[index]];
  return Boolean(before && day && mondayOf(before.date) !== mondayOf(day.date));
};

function DayCell({
  day,
  today,
  width,
  dishes,
  apart,
  selected,
  onPress,
}: {
  day: MealDay;
  today: IsoDate;
  width: number;
  dishes: boolean;
  apart: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const mains = day.meals.filter((meal) => !meal.side);
  const isToday = day.date === today;
  const tone = selected ? "onSelection" : "muted";
  const month = monthShort(Number(day.date.slice(5, 7)));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={dayOptionLabel(day, today)}
      style={({ pressed }) => [
        styles.cell,
        dishes ? styles.wideCell : styles.slimCell,
        {
          width,
          marginLeft: apart ? WEEK_GAP : 0,
          backgroundColor: selected ? colors.selection : colors.card,
          borderColor: selected ? colors.selection : colors.frame,
        },
        pressed ? { opacity: PRESSED_OPACITY } : null,
      ]}
    >
      <View style={dishes ? styles.wideDate : styles.slimDate}>
        <Txt
          variant="meta"
          weight="semibold"
          tone={selected ? "onSelection" : isToday ? "accentText" : "muted"}
          fit={!dishes}
        >
          {isToday ? "Heute" : weekdayShort(day.date)}
        </Txt>
        <Txt variant="metric" tone={selected ? "onSelection" : "text"} style={dishes ? styles.wideNumber : null}>
          {dayOfMonth(day.date)}
        </Txt>
        <Txt variant="small" tone={tone}>
          {month}
        </Txt>
      </View>
      {dishes ? (
        <View style={styles.dishes}>
          {(mains.length ? mains : day.meals).map((meal, index) => (
            <Txt key={index} variant="meta" tone={selected ? "onSelection" : "text"}>
              {meal.parts[0] ?? ""}
            </Txt>
          ))}
        </View>
      ) : null}
      {selected ? <SelectionRing radius={RADIUS.card} over={FRAME} /> : null}
    </Pressable>
  );
}

const WEEK_GAP = SPACE.m;
const FRAME = StyleSheet.hairlineWidth;

const styles = StyleSheet.create({
  row: { gap: SPACE.s, alignItems: "stretch" },
  cell: { borderRadius: RADIUS.card, borderWidth: FRAME },
  slimCell: { paddingVertical: SPACE.s, paddingHorizontal: SPACE.xs, alignItems: "center" },
  slimDate: { alignItems: "center" },
  wideCell: { padding: SPACE.m, gap: SPACE.s },
  wideDate: { flexDirection: "row", alignItems: "baseline", gap: SPACE.xs + LINE_GAP },
  wideNumber: { fontSize: 22, lineHeight: 28 },
  dishes: { gap: SPACE.xs },
});
