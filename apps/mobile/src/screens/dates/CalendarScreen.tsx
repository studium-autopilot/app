import { addDays, parseIsoDate, semesterDates, semesterOfDate, type IsoDate } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector, type DatesView } from "../../state/store";
import {
  Card,
  EVENT_KIND_LABEL,
  KindLegend,
  kindsBetween,
  MonthGrid,
  monthWeeks,
  monthYear,
  phaseLegend,
  phasesBetween,
  Screen,
  SPACE,
  TAP,
  Txt,
  useHeldHeight,
  useLayout,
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

const LEGEND = (["exam", "deadline", "uni", "event"] as const).map((kind) => ({ kind, label: EVENT_KIND_LABEL[kind] }));
/**
 * What the first screen keeps under an iPad's month: the card's foot, the gap, the selected day's line and two rows of about
 * 55 pt, and the home indicator (shots of 12.11.). The month drops to two lanes where three would push them below.
 */
const DAY_ROOM = 200;
/**
 * Termine: the month across the full width (titled chips on an iPad, kind dots on a phone; the exam periods and the time without
 * lectures as bands under the days), the selected day under it with its lectures, every window open today by its closing day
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
  const focus = useWindowFocus();
  const { today } = useNow();
  const { wide, gap } = useLayout();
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
  const entries = useMemo(() => monthEntries(events, study), [events, study]);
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
  // An iPad in landscape names the kinds in the month's head line, where they stay in sight above the chips (review o1, gap 7:
  // under the month they lay under the band); narrower, the head holds only the month's name and buttons, and the legend stays
  // under the month, in sight there.
  const weeksShown = monthWeeks(month.year, month.month);
  const monthKinds = kindsBetween(
    weeksShown[0] ?? today,
    addDays(weeksShown[weeksShown.length - 1] ?? today, 6),
    entries,
  );
  const monthPhases = phaseLegend(
    phasesBetween(weeksShown[0] ?? today, addDays(weeksShown[weeksShown.length - 1] ?? today, 6), phases.phaseOn),
  );
  // Obsidian's head had "Heute"; it shows where the month or the day isn't today's.
  const away = month.year !== start.year || month.month !== start.month || selected !== today;
  const toToday = () => {
    setMonth({ year: start.year, month: start.month });
    setSelected(today);
  };
  // A day with fewer dates, or a month of five weeks, must not shorten the page: the month would move under the finger.
  const hold = useHeldHeight();

  // The month is the page's main object: its name in the serif of a card's head (`section`, as Lernplan's "Heute"), not a caps
  // label (review o4: "NOVEMBER 2026" at 11 pt was the weakest head on the page); it wraps rather than shrinks at larger text.
  const calendar = (
    <Card>
      <View style={styles.monthHead}>
        <View accessibilityRole="header" style={styles.monthName}>
          <Txt variant="section">{monthYear(month.year, month.month)}</Txt>
        </View>
        <View style={styles.headerButtons}>
          {wide ? (
            <View style={styles.headLegend}>
              <KindLegend legend={LEGEND} kinds={monthKinds} chips phases={monthPhases} />
            </View>
          ) : null}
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
      <MonthGrid
        year={month.year}
        month={month.month}
        today={today}
        selected={selected}
        entries={entries}
        onSelect={setSelected}
        dayLabel={(day) => dayLabel(events, day, phases.phaseOn(day), lecturesOn(day).length)}
        phaseOn={phases.phaseOn}
        legend={LEGEND}
        legendBelow={!wide}
        firstScreenRoom={DAY_ROOM}
      />
    </Card>
  );

  return (
    <>
      <Screen
        {...refresh}
        scrollRef={focus.scroll}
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
          {calendar}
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
  headLegend: { marginRight: SPACE.l },
  todayButton: { height: TAP, paddingHorizontal: SPACE.s, justifyContent: "center" },
});
