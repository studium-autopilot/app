import type { IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import {
  Button,
  count,
  distance,
  eventKindOf,
  joinParts,
  longDay,
  RADIUS,
  SPACE,
  timeRange,
  Txt,
  useKindColour,
  useTheme,
} from "../../ui";
import { dateKey } from "./calendarDates";
import { DateLine } from "./DateLine";
import { daySpan } from "./dayItems";
import { lectureFreeWord } from "./dayPhases";
import { DayTimeline } from "./DayTimeline";
import { newDateOn } from "./openItem";
import type { Calendar } from "./useCalendar";

/**
 * The selected day whole: its name and how far off it is, what is due that day on top, since it holds for the whole day, then the
 * day on its time axis. A day with nothing says so and offers a new date.
 */
export function DayPanel({
  day,
  calendar,
  onToday,
  onShowAll,
}: {
  day: IsoDate;
  calendar: Calendar;
  /** Back to today; none where the page's head has it. */
  onToday?: () => void;
  onShowAll: () => void;
}) {
  const { colors } = useTheme();
  const { today, minute, itemsOn, phases, events, hiddenOn } = calendar;
  const items = itemsOn(day);
  const span = daySpan(items);
  const lectures = items.timed.filter((item) => item.kind === "lecture" && !item.struck).length;
  const hidden = hiddenOn(day);
  const free = lectureFreeWord(
    day,
    events.filter((e) => e.start <= day && (e.end ?? e.start) >= day),
    phases,
  );
  const facts = joinParts(
    day === today ? "heute" : distance(day, today),
    free,
    lectures > 0 && count(lectures, "Lehrveranstaltung", "Lehrveranstaltungen"),
    span && timeRange(span.start, span.end),
  );
  const nothing = !items.timed.length && !items.due.length && !items.allDay.length;
  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <View style={styles.name} accessibilityRole="header">
          <Txt variant="metric">{longDay(day)}</Txt>
          <Txt variant="meta" tone="muted">
            {facts}
          </Txt>
        </View>
        {onToday && day !== today ? (
          <Button label="Heute" small onPress={onToday} accessibilityLabel="Zu heute" />
        ) : null}
      </View>
      {items.due.length || items.allDay.length ? (
        <View style={styles.due}>
          {[...items.due, ...items.allDay].map((date) => (
            <DueBox key={dateKey(date)} deadline={eventKindOf(date) === "deadline"}>
              <DateLine date={date} day={day} calendar={calendar} counted={false} />
            </DueBox>
          ))}
        </View>
      ) : null}
      <DayTimeline day={day} items={items.timed} today={today} minute={minute} />
      {nothing ? (
        <View style={[styles.empty, { borderColor: colors.border }]}>
          <Txt variant="meta" tone="muted">
            {hidden ? "Nichts, was du musst." : "Keine Termine an diesem Tag."}
          </Txt>
          <Button label="Termin eintragen" icon="plus" variant="quiet" small onPress={() => newDateOn(day)} />
        </View>
      ) : null}
      {hidden ? (
        <Button
          label={`${count(hidden, "freiwilligen Termin", "freiwillige Termine")} zeigen`}
          icon="eye"
          variant="quiet"
          flush="leading"
          small
          onPress={onShowAll}
        />
      ) : null}
    </View>
  );
}

function DueBox({ deadline, children }: { deadline: boolean; children: React.ReactNode }) {
  const theme = useTheme();
  const colour = useKindColour()("deadline");
  return (
    <View
      style={[
        styles.box,
        deadline
          ? { backgroundColor: theme.tint(colour, "row", theme.colors.card), borderColor: theme.marks.warn }
          : { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: SPACE.m },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  name: { flex: 1, minWidth: 0 },
  due: { gap: SPACE.xs },
  box: { borderRadius: RADIUS.control, borderWidth: 1, paddingHorizontal: SPACE.s },
  empty: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: RADIUS.card,
    paddingVertical: SPACE.m,
    paddingHorizontal: SPACE.m,
  },
});
