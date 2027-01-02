import { addDays, layoutLanes, type IsoDate } from "@studium-autopilot/core";
import { Pressable, StyleSheet, View } from "react-native";
import { DayNumber, dayOfMonth, RADIUS, SPACE, textLine, Txt, useTheme, weekdayShort } from "../../ui";
import type { DayItems, TimedItem } from "./dayItems";
import { DueMarks } from "./DueMarks";
import { useItemColour } from "./useItemColour";

/** The hours a day's picture shows; what lies outside stands at its edge. */
const FROM = 8 * 60;
const TO = 20 * 60;
const PICTURE = 52;
const PICTURE_WIDTH = 32;
const LEAST = 3;
const DUE = 8;

export function weekStripHeight(fontScale: number): number {
  return Math.ceil(textLine("caps", fontScale) + textLine("denseTitle", fontScale) + PICTURE + DUE + 34);
}

/**
 * A phone's week: under each day a small picture of it, every lecture and date where it stands between morning and evening, in
 * its module's colour. A full morning, a free Friday and two courses at once show before a day is opened; a day with a deadline
 * carries its mark under the picture.
 */
export function WeekStrip({
  monday,
  selected,
  today,
  itemsOn,
  onSelect,
  labelOf,
}: {
  monday: IsoDate;
  selected: IsoDate;
  today: IsoDate;
  itemsOn: (day: IsoDate) => DayItems;
  onSelect: (day: IsoDate) => void;
  labelOf: (day: IsoDate) => string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.week}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const day = addDays(monday, i);
        const isSelected = day === selected;
        const items = itemsOn(day);
        return (
          <Pressable
            key={day}
            onPress={() => onSelect(day)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={labelOf(day)}
            style={[
              styles.day,
              { borderColor: isSelected ? colors.borderStrong : colors.bg },
              isSelected ? { backgroundColor: colors.card } : null,
            ]}
          >
            <Txt variant="caps" tone={day === today ? "accentText" : i > 4 ? "faint" : "muted"}>
              {weekdayShort(day)}
            </Txt>
            <DayNumber label={dayOfMonth(day).replace(".", "")} today={day === today} selected={isSelected} />
            <DayPicture items={items.timed} />
            <View style={styles.due}>
              <DueMarks dates={items.due} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function DayPicture({ items }: { items: readonly TimedItem[] }) {
  const { colors } = useTheme();
  const colourOf = useItemColour();
  const held = items.filter((item) => !item.struck);
  const lanes = layoutLanes(held.map((i) => ({ day: i.day, start: i.start, end: i.end, placeholder: false })));
  const y = (minute: number) => ((Math.min(TO, Math.max(FROM, minute)) - FROM) / (TO - FROM)) * PICTURE;
  return (
    <View style={[styles.picture, { backgroundColor: colors.surface2 }]}>
      {held.map((item, i) => {
        const { lane = 0, lanes: of = 1 } = lanes[i] ?? {};
        const top = Math.min(y(item.start), PICTURE - LEAST);
        const each = PICTURE_WIDTH / of;
        return (
          <View
            key={item.key}
            style={{
              position: "absolute",
              top,
              height: Math.max(LEAST, y(item.end) - top - 1),
              left: lane * each,
              width: each - (lane < of - 1 ? 1 : 0),
              backgroundColor: colourOf(item).line,
              borderRadius: RADIUS.mark,
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: "row", paddingTop: 2 },
  day: {
    flex: 1,
    alignItems: "center",
    gap: SPACE.xs,
    paddingVertical: SPACE.s - 2,
    borderRadius: RADIUS.card,
    borderWidth: 1,
  },
  picture: { width: PICTURE_WIDTH, height: PICTURE, borderRadius: RADIUS.cell, overflow: "hidden" },
  due: { height: DUE, justifyContent: "center" },
});
