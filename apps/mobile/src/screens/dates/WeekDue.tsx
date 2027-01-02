import { lastDay, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  eventKindOf,
  joinParts,
  linesHold,
  RADIUS,
  textLine,
  textScale,
  Txt,
  TYPE,
  useKindColour,
  useTheme,
} from "../../ui";
import { eventHref, eventTitle, eventWhen } from "../model/events";
import { moduleShort } from "../model/moduleNames";
import { dateKey, type CalendarDate } from "./calendarDates";
import { shortTitle } from "./calendarModel";
import { clockOn } from "./dateFacts";
import type { Calendar } from "./useCalendar";

/** A day shows this many under its head, the rest behind "+n", which opens the day in the list beside it. */
const MOST = 2;
const GAP = 2;
const PAD = 3;

const chipHeight = (fontScale: number) => 3 * textLine("small", fontScale) + 2 * PAD;

/** What has no place on the week's time axis: deadlines, and dates of the whole day. Periods lie over the days as bars. */
export function dueOn(calendar: Calendar, day: IsoDate): CalendarDate[] {
  const { due, allDay } = calendar.itemsOn(day);
  const single = allDay.filter((date) => lastDay(date) === date.start && eventKindOf(date) !== "lectureFree");
  return [...due.filter((date) => !calendar.settled(date)), ...single];
}

export function weekDueHeight(counts: readonly number[], fontScale: number): number {
  const most = Math.max(0, ...counts);
  if (!most) return 0;
  const chips = Math.min(most, MOST);
  return chips * (chipHeight(fontScale) + GAP) + (most > MOST ? textLine("small", fontScale) : 0) + 6;
}

/** What is due on a day of an iPad's week, under its head: named in two lines, with its hour and module. A tap opens it. */
export function WeekDue({
  dates,
  day,
  calendar,
  width,
  onMore,
}: {
  dates: readonly CalendarDate[];
  day: IsoDate;
  calendar: Calendar;
  /** The column's. */ width: number;
  onMore: () => void;
}) {
  const theme = useTheme();
  const kindColour = useKindColour();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.due}>
      {dates.slice(0, MOST).map((date) => {
        const deadline = eventKindOf(date) === "deadline";
        const colour = kindColour(eventKindOf(date));
        const module = date.moduleCode ? moduleShort(calendar.study.catalog, date.moduleCode) : null;
        const clock = clockOn(date, day);
        const words = (name: string | null | undefined) => [clock, name].filter(Boolean).join(" ");
        const line = { width: width - 2 * GAP - 12, size: TYPE.small * textScale("small", fontScale) };
        const under = linesHold(words(module), line, 1) ? words(module) : words(date.moduleCode);
        return (
          <Pressable
            key={dateKey(date)}
            onPress={() => router.push(eventHref(date.id))}
            accessibilityRole="button"
            accessibilityLabel={joinParts(eventTitle(date), eventWhen(date, calendar.today), module)}
            style={[
              styles.chip,
              {
                height: chipHeight(fontScale),
                backgroundColor: theme.tint(colour, "row", theme.colors.card),
                borderColor: deadline ? theme.marks.warn : theme.colors.border,
              },
            ]}
          >
            <Txt variant="label" numberOfLines={2} style={styles.name}>
              {shortTitle(eventTitle(date))}
            </Txt>
            <Txt variant="small" tabular tone={deadline ? "warn" : "muted"} numberOfLines={1}>
              {under}
            </Txt>
          </Pressable>
        );
      })}
      {dates.length > MOST ? (
        <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={`${dates.length - MOST} weitere`}>
          <Txt variant="small" tone="muted" center>{`+${dates.length - MOST}`}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  due: { flex: 1, minWidth: 0, gap: GAP, paddingHorizontal: GAP },
  chip: {
    borderWidth: 1,
    borderRadius: RADIUS.day,
    paddingHorizontal: 5,
    paddingVertical: PAD - 1,
    overflow: "hidden",
  },
  name: { flexGrow: 1 },
});
