import { parseIsoDate, semesterDates, semesterOfDate, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { shallowEqual, useActions, useSnapshotSelector, type DatesView } from "../../state/store";
import {
  Card,
  MonthGrid,
  monthGridHeight,
  monthYear,
  Screen,
  SPACE,
  TAP,
  Txt,
  useHeldHeight,
  useLayout,
  useScreenRest,
} from "../../ui";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { VpnNotice } from "../shared/VpnNotice";
import { calendarDates, hiddenCount, isRequired } from "./calendarDates";
import { DateLists } from "./DateLists";
import { CALENDAR_BUTTON_INSET, CalendarHeaderIcon } from "./CalendarHeaderIcon";
import { dayLabel, monthEntries } from "./calendarModel";
import { DatesSwitch } from "./DatesSwitch";
import { dayLectures } from "./dayLectures";
import { dayPhases } from "./dayPhases";
import { missingGroups } from "./groups";
import { TopicSheet } from "./TopicSheet";
import { useWindowFocus } from "./useWindowFocus";

/**
 * What the first screen keeps under an iPad's month: the card's head and foot, the gap, the selected day's line and two rows of
 * about 55 pt.
 */
const DAY_ROOM = 276;
/** The least an iPad's month takes: a low window scrolls rather than hide the dates behind "+n". */
const LEAST_MONTH = 480;
/**
 * Termine: the month across the full width (titles on an iPad, module codes on a phone; the exam periods and the time without
 * lectures as the ground of their days), the selected day under it with its lectures, every window open today by its closing day
 * ("Läuft": the registrations, whose own page this replaces), then "Später · N Termine" (the next eight, the rest on a tap) and
 * "Vergangen · N Termine" (the semester's, folded), as Obsidian's page ended; a row opens the event. Over it all the switch
 * "Pflicht | Alles" and the topics (`DatesSwitch`).
 */
export function CalendarScreen() {
  const { study, interests, timetable, courseGroups, stored } = useSnapshotSelector(
    (s) => ({
      study: s.study,
      interests: s.interests,
      timetable: s.timetable,
      courseGroups: s.courseGroups,
      stored: s.settings.datesView,
    }),
    shallowEqual,
  );
  const actions = useActions();
  const { today } = useNow();
  const { regular, gap } = useLayout();
  const { fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rest = useScreenRest(regular);
  const canvas = rest.value !== null ? Math.max(LEAST_MONTH, rest.value - DAY_ROOM) : null;
  const focus = useWindowFocus({ ready: !regular || canvas !== null, covered: insets.top });
  const [width, setWidth] = useState(0);
  const refresh = useRefresh();
  const start = parseIsoDate(today) ?? { year: 2026, month: 1, day: 1 };
  const [month, setMonth] = useState({ year: start.year, month: start.month });
  const [selected, setSelected] = useState<IsoDate>(today);
  const [filterOpen, setFilterOpen] = useState(false);
  const [view, setView] = useState<DatesView>(stored);
  const semester = semesterOfDate(today);
  const semesterStart = semesterDates(study.calendar, semester).start;
  const all = useMemo(() => calendarDates(study, today), [study, today]);
  const events = useMemo(() => (view === "all" ? all : all.filter(isRequired)), [all, view]);
  const entries = useMemo(() => monthEntries(events, study, today), [events, study, today]);
  const phases = useMemo(() => dayPhases(all, study.calendar), [all, study.calendar]);
  const lecturesOn = useMemo(() => {
    const missing = missingGroups(courseGroups, semester);
    const days = new Map<IsoDate, ReturnType<typeof dayLectures>>();
    return (day: IsoDate) => {
      const known = days.get(day) ?? dayLectures(timetable, missing, day, phases.lectureFree(day) !== null);
      days.set(day, known);
      return known;
    };
  }, [timetable, courseGroups, semester, phases]);
  const step = (delta: number) =>
    setMonth(({ year, month: m }) => {
      const index = year * 12 + (m - 1) + delta;
      return { year: Math.floor(index / 12), month: (index % 12) + 1 };
    });
  // Obsidian's head had "Heute"; it shows where the month or the day isn't today's.
  const away = month.year !== start.year || month.month !== start.month || selected !== today;
  const toToday = () => {
    setMonth({ year: start.year, month: start.month });
    setSelected(today);
  };
  // A day with fewer dates, or a month of five weeks, must not shorten the page: the month would move under the finger.
  const hold = useHeldHeight();

  // The month takes its height before its width is known, so nothing under it moves when it is drawn.
  const monthHeight = canvas ?? (regular ? 1 : monthGridHeight(month.year, month.month, fontScale));

  // The month is the page's main object: its name in the serif of a card's head (`section`, as Lernplan's "Heute"), not a caps
  // label (review o4: "NOVEMBER 2026" at 11 pt was the weakest head on the page); it wraps rather than shrinks at larger text.
  const calendar = (
    <Card>
      <View style={styles.monthHead}>
        <View accessibilityRole="header" style={styles.monthName}>
          <Txt variant="section">{monthYear(month.year, month.month)}</Txt>
        </View>
        <View style={styles.headerButtons}>
          {away ? (
            <Pressable
              onPress={toToday}
              accessibilityRole="button"
              accessibilityLabel="Zu heute"
              hitSlop={4}
              style={styles.todayButton}
            >
              <Txt variant="meta" tone="accentText" weight="semibold">
                Heute
              </Txt>
            </Pressable>
          ) : null}
          <CalendarHeaderIcon name="chevron.left" label="Voriger Monat" onPress={() => step(-1)} />
          <CalendarHeaderIcon name="chevron.right" label="Nächster Monat" onPress={() => step(1)} />
        </View>
      </View>
      <View style={{ minHeight: monthHeight }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (!regular || canvas !== null) ? (
          <MonthGrid
            year={month.year}
            month={month.month}
            today={today}
            selected={selected}
            entries={entries}
            onSelect={setSelected}
            dayLabel={(day) => dayLabel(events, day, phases.phaseOn(day), lecturesOn(day).length)}
            phaseOn={phases.phaseOn}
            width={width}
            {...(canvas !== null ? { height: canvas } : {})}
          />
        ) : null}
      </View>
    </Card>
  );

  return (
    <>
      <Screen
        {...refresh}
        scrollRef={focus.scroll}
        onScrollBeginDrag={rest.freeze}
        head={{
          title: "Termine",
          actions: [{ icon: "plus", label: "Neuer Termin", onPress: () => router.push("/termin-neu") }],
        }}
      >
        <View style={[{ gap }, hold.style]} onLayout={hold.onLayout}>
          <VpnNotice />
          <DatesSwitch
            view={view}
            onChange={(next) => {
              setView(next);
              void actions.settings.setDatesView(next);
            }}
            hidden={hiddenCount(all, semesterStart)}
            topicsOff={interests.hiddenTopics.size}
            onTopics={() => setFilterOpen(true)}
          />
          <View onLayout={rest.measure}>{calendar}</View>
          <DateLists
            all={all}
            events={events}
            selected={selected}
            today={today}
            semesterStart={semesterStart}
            phases={phases}
            lectures={lecturesOn(selected)}
            windowPlace={focus.place}
          />
        </View>
      </Screen>
      <TopicSheet visible={filterOpen} onClose={() => setFilterOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  monthHead: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  monthName: { flex: 1, minWidth: 0 },
  // The buttons keep their 44 pt squares without making the head taller; the last glyph ends at the card's padding.
  headerButtons: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: -CALENDAR_BUTTON_INSET,
    marginRight: -CALENDAR_BUTTON_INSET,
  },
  todayButton: { height: TAP, paddingHorizontal: SPACE.s, justifyContent: "center" },
});
