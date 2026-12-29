import { lastDay, type IsoDate } from "@studium-autopilot/core";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type HostInstance } from "react-native";
import { loginLock } from "../../runtime/loginLock";
import { useSnapshotSelector } from "../../state/store";
import {
  Button,
  count,
  dayMonth,
  dayOfMonth,
  LockCard,
  SPACE,
  textScale,
  Txt,
  useLayout,
  useTheme,
  weekdayShort,
} from "../../ui";
import { agendaAfter, agendaWeeks, type AgendaDay } from "./agendaWeeks";
import { dateKey } from "./calendarDates";
import { comingDates, comingDay, eventsBefore, eventsOn, openWindows } from "./calendarModel";
import { DateLine } from "./DateLine";
import type { Calendar } from "./useCalendar";

/** The agenda shows this many dates until the student opens the rest. */
const FIRST = 10;

/**
 * What the calendar's day doesn't show: every window open now by its closing day ("Läuft"), then what comes after the chosen day, week
 * by week, and the semester's past, folded. A day's dates hang under its number, so the eye runs down one column of days.
 */
export function Agenda({
  calendar,
  selected,
  panel,
  windowPlace,
}: {
  calendar: Calendar;
  selected: IsoDate;
  /** The chosen day's own dates stand in a panel beside this list; without one it holds them too (`agendaAfter`). */
  panel: boolean;
  /** Where a link to the registrations leads (`useWindowFocus`). */
  windowPlace?: { ref: (view: HostInstance | null) => void; onLayout: () => void };
}) {
  const { events, today, semesterStart, settled } = calendar;
  const { gap } = useLayout();
  const uniLogin = useSnapshotSelector((s) => s.connections.uniLogin);
  const [allLater, setAllLater] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const after = agendaAfter(selected, panel);
  const running = openWindows(events, today, panel ? selected : null, settled, semesterStart);
  const coming = comingDates(events, after, new Set([...running, ...(panel ? eventsOn(events, selected) : [])]));
  const past = useMemo(() => eventsBefore(events, today, semesterStart), [events, today, semesterStart]);
  const weeks = agendaWeeks(allLater ? coming : coming.slice(0, FIRST), today, (date) => comingDay(date, after));
  const lock = loginLock(uniLogin);
  const days = (list: readonly AgendaDay[], ended = false) =>
    list.map(({ day, dates }) => (
      <DayRow key={`${day}@${dates[0]?.id}`} day={day}>
        {dates.map((date) => (
          <DateLine key={dateKey(date)} date={date} day={day} calendar={calendar} counted={!ended} />
        ))}
      </DayRow>
    ));
  return (
    <View style={{ gap }}>
      {running.length ? (
        <View {...windowPlace}>
          <Head title="Läuft" />
          {running.map((date) => {
            const closes = date.window ? date.window.closes : date.end;
            return (
              <DayRow key={dateKey(date)} day={closes ?? null} dated>
                <DateLine date={date} day={closes ?? null} calendar={calendar} />
              </DayRow>
            );
          })}
        </View>
      ) : null}
      {weeks.map((week) => (
        <View key={week.monday}>
          <Head title={week.label} />
          {days(week.days)}
        </View>
      ))}
      {coming.length > FIRST ? (
        <Button
          label={
            allLater ? "Weniger zeigen" : `${count(coming.length - FIRST, "weiterer Termin", "weitere Termine")} zeigen`
          }
          small
          onPress={() => setAllLater(!allLater)}
        />
      ) : null}
      {past.length ? (
        <View>
          <Pressable
            onPress={() => setPastOpen(!pastOpen)}
            accessibilityRole="button"
            accessibilityState={{ expanded: pastOpen }}
            style={styles.past}
          >
            <Txt variant="meta" tone="accentText" weight="semibold">
              {pastOpen
                ? "Vergangenes zuklappen"
                : `${count(past.length, "vergangener Termin", "vergangene Termine")} seit ${dayMonth(semesterStart)}`}
            </Txt>
          </Pressable>
          {pastOpen
            ? agendaWeeks(past, today, lastDay).map((week) => (
                <View key={week.monday}>
                  <Head title={week.label} />
                  {days(week.days, true)}
                </View>
              ))
            : null}
        </View>
      ) : null}
      {lock ? (
        <LockCard
          lock={lock}
          title="Abgaben aus ILIAS"
          text="Mit deinem Uni-Login kommen die Abgabetermine deiner Kurse dazu."
        />
      ) : null}
    </View>
  );
}

function Head({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="header" style={[styles.head, { borderBottomColor: colors.border }]}>
      <Txt variant="section">{title}</Txt>
    </View>
  );
}

/** Wide enough for "30.11.", so every list's names start on one line. */
const DATE_WIDTH = 44;

/** `dated`: the day with its month, where no week's head names it. */
function DayRow({ day, dated, children }: { day: IsoDate | null; dated?: boolean; children: ReactNode }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.day, { borderBottomColor: colors.border }]}>
      <View style={[styles.date, { width: DATE_WIDTH * textScale("denseTitle", fontScale) }]} accessible={false}>
        {day ? (
          <>
            <Txt variant="denseTitle" tabular>
              {dated ? dayMonth(day) : dayOfMonth(day)}
            </Txt>
            <Txt variant="small" tone="muted">
              {weekdayShort(day)}
            </Txt>
          </>
        ) : null}
      </View>
      <View style={styles.dates}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { paddingBottom: SPACE.xs, borderBottomWidth: StyleSheet.hairlineWidth },
  day: { flexDirection: "row", gap: SPACE.s, borderBottomWidth: StyleSheet.hairlineWidth },
  date: { paddingTop: SPACE.s },
  dates: { flex: 1, minWidth: 0 },
  past: { minHeight: 44, justifyContent: "center" },
});
