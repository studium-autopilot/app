import { addDays, doneWithTwin, parseIsoDate, semesterDates, semesterOfDate, type IsoDate, type StudyEvent } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { Card } from "../../ui/Card";
import { DenseRow } from "../../ui/DenseRow";
import { EmptyState } from "../../ui/EmptyState";
import { count, dayMonth, joinParts, monthYear, shortDate } from "../../ui/format";
import { LockCard } from "../../ui/LockCard";
import { loginLock } from "../../ui/loginLock";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { EVENT_KIND_LABEL } from "../../ui/labels";
import { KindLegend, MonthGrid } from "../../ui/MonthGrid";
import { kindsBetween, monthWeeks } from "../../ui/monthLanes";
import { phaseLegend, phasesBetween } from "../../ui/monthPhases";
import { Txt } from "../../ui/Text";
import { RowGroup } from "../../ui/RowGroup";
import { Screen, Section } from "../../ui/Screen";
import { SPACE, TAP } from "../../ui/theme";
import { useHeldHeight } from "../../ui/useHeldHeight";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { EventRow } from "../shared/EventRow";
import { VpnNotice } from "../shared/VpnNotice";
import { calendarEvents, dayLabel, eventsAfter, eventsBefore, eventsOn, monthEntries, newDay } from "./calendarModel";
import { dayPhases, isPhase, lectureFreeWord } from "./dayPhases";
import { TopicSheet } from "./TopicSheet";

const LEGEND = (["exam", "deadline", "uni", "event"] as const).map((kind) => ({ kind, label: EVENT_KIND_LABEL[kind] }));
/** "Später" shows this many until the student opens the rest. */
const LATER = 8;
/**
 * What the first screen keeps under an iPad's month: the card's foot, the gap, the selected day's line and two rows of about
 * 55 pt, and the home indicator (shots of 12.11.). The month drops to two lanes where three would push them below.
 */
const DAY_ROOM = 200;
/**
 * Termine: the month across the full width (titled chips on an iPad, kind dots on a phone; the exam periods and the time without
 * lectures as bands under the days), the selected day's events under it, then "Später · N Termine" (the next eight, the rest on
 * a tap) and "Vergangen · N Termine" (the semester's, folded), as Obsidian's page ended; a row opens the event. Topics and
 * groups behind the filter symbol.
 */
export function CalendarScreen() {
  const { study, connections, interests } = useSnapshot();
  const { today } = useNow();
  const { colors } = useTheme();
  const { regular, wide, gap, pad } = useLayout();
  // A phone's rows: about 48 pt, states as coloured words, so the day's list starts on the first screen under the month.
  const compact = !regular;
  const refresh = useRefresh();
  const start = parseIsoDate(today) ?? { year: 2026, month: 1, day: 1 };
  const [month, setMonth] = useState({ year: start.year, month: start.month });
  const [selected, setSelected] = useState<IsoDate>(today);
  const [filterOpen, setFilterOpen] = useState(false);
  const [allLater, setAllLater] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const events = useMemo(() => calendarEvents(study, today), [study, today]);
  const entries = useMemo(() => monthEntries(events, study), [events, study]);
  const phases = useMemo(() => dayPhases(events, study.calendar), [events, study.calendar]);
  const ofDay = eventsOn(events, selected);
  const after = useMemo(() => eventsAfter(events, selected), [events, selected]);
  const later = allLater ? after : after.slice(0, LATER);
  const semesterStart = semesterDates(study.calendar, semesterOfDate(today)).start;
  const past = useMemo(() => eventsBefore(events, today, semesterStart), [events, today, semesterStart]);
  // A phase isn't ticked off: one ticked before it was a phase still reads as running. One submission is one tick (`doneWithTwin`).
  const ticked = useMemo(() => doneWithTwin(events, study.eventStates), [events, study.eventStates]);
  const done = (event: StudyEvent) => !isPhase(event) && ticked(event);
  const step = (delta: number) =>
    setMonth(({ year, month: m }) => {
      const index = year * 12 + (m - 1) + delta;
      return { year: Math.floor(index / 12), month: (index % 12) + 1 };
    });
  const filtered = interests.hiddenTopics.size > 0;
  // An iPad in landscape names the kinds in the month's head line, where they stay in sight above the chips (review o1, gap 7:
  // under the month they lay under the band); narrower, the head holds only the month's name and buttons, and the legend stays
  // under the month, in sight there.
  const weeksShown = monthWeeks(month.year, month.month);
  const monthKinds = kindsBetween(weeksShown[0] ?? today, addDays(weeksShown[weeksShown.length - 1] ?? today, 6), entries);
  const monthPhases = phaseLegend(phasesBetween(weeksShown[0] ?? today, addDays(weeksShown[weeksShown.length - 1] ?? today, 6), phases.phaseOn));
  // Obsidian's head had "Heute"; it shows where the month or the day isn't today's.
  const away = month.year !== start.year || month.month !== start.month || selected !== today;
  const toToday = () => {
    setMonth({ year: start.year, month: start.month });
    setSelected(today);
  };
  // A day with fewer dates, or a month of five weeks, must not shorten the page: the month would move under the finger.
  const hold = useHeldHeight();
  const lock = loginLock(connections.uniLogin);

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
            <Pressable onPress={toToday} accessibilityRole="button" accessibilityLabel="Zu heute" hitSlop={4} style={styles.todayButton}>
              <Txt variant="meta" tone="accentText" style={styles.todayLabel}>
                Heute
              </Txt>
            </Pressable>
          ) : null}
          <HeaderIcon name="chevron.left" label="Voriger Monat" onPress={() => step(-1)} />
          <HeaderIcon name="chevron.right" label="Nächster Monat" onPress={() => step(1)} />
          <HeaderIcon
            name={filtered ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle"}
            label="Filter"
            onPress={() => setFilterOpen(true)}
            color={filtered ? colors.accentText : undefined}
          />
        </View>
      </View>
      <MonthGrid
        year={month.year}
        month={month.month}
        today={today}
        selected={selected}
        entries={entries}
        onSelect={setSelected}
        dayLabel={(day) => dayLabel(events, day, phases.phaseOn(day))}
        phaseOn={phases.phaseOn}
        legend={LEGEND}
        legendBelow={!wide}
        firstScreenRoom={DAY_ROOM}
      />
    </Card>
  );

  const day = (
    // The day as Mensa's and the lists' heads write it ("Heute · Mo 16.11."): the long form stood alone among them.
    <RowGroup label={joinParts(selected === today && "Heute", shortDate(selected, today), lectureFreeWord(selected, ofDay, phases))}>
      {ofDay.length ? (
        ofDay.map((event) => <EventRow key={event.id} event={event} today={today} done={done(event)} compact={compact} underDay={selected} />)
      ) : (
        <View style={{ paddingHorizontal: pad }}>
          <EmptyState text="Keine Termine an diesem Tag." />
        </View>
      )}
    </RowGroup>
  );

  // One column on every device, as Obsidian's page (Philip, 11.11.: no split on the iPad): the selected day right under the
  // month, then "Später". The lock card comes last: between the month and the day it pushed the list below the first screen.
  const lists = (
    <Section sections>
      {day}
      {after.length ? (
        <RowGroup label={joinParts("Später", count(after.length, "Termin", "Termine"))}>
          {later.map((event, i) => (
            <EventRow key={event.id} event={event} today={today} done={done(event)} compact={compact} day={newDay(later, i) ? "first" : "same"} />
          ))}
          {after.length > LATER ? (
            <DenseRow
              title={allLater ? "Weniger zeigen" : `${count(after.length - LATER, "weiterer Termin", "weitere Termine")} zeigen`}
              end={{ kind: "disclosure", open: allLater }}
              onPress={() => setAllLater(!allLater)}
            />
          ) : null}
        </RowGroup>
      ) : null}
      {past.length ? (
        <RowGroup label={joinParts("Vergangen", count(past.length, "Termin", "Termine"))}>
          <DenseRow
            title={pastOpen ? "Zuklappen" : `Seit ${dayMonth(semesterStart)}, die letzten zuerst`}
            end={{ kind: "disclosure", open: pastOpen }}
            onPress={() => setPastOpen(!pastOpen)}
          />
          {pastOpen
            ? past.map((event, i) => (
                <EventRow key={event.id} event={event} today={today} done={done(event)} compact={compact} day={newDay(past, i, true) ? "first" : "same"} ended />
              ))
            : null}
        </RowGroup>
      ) : null}
      {lock ? <LockCard lock={lock} title="Abgaben aus ILIAS" text="Mit deinem Uni-Login kommen die Abgabetermine deiner Kurse dazu." /> : null}
    </Section>
  );

  return (
    <>
      <Screen {...refresh} head={{ title: "Termine", actions: [{ icon: "plus", label: "Neuer Termin", onPress: () => router.push("/termin-neu") }] }}>
        <View style={[{ gap }, hold.style]} onLayout={hold.onLayout}>
          <VpnNotice />
          {calendar}
          {lists}
        </View>
      </Screen>
      <TopicSheet visible={filterOpen} onClose={() => setFilterOpen(false)} />
    </>
  );
}

function HeaderIcon({ name, label, onPress, color }: { name: "chevron.left" | "chevron.right" | "line.3.horizontal.decrease.circle" | "line.3.horizontal.decrease.circle.fill"; label: string; onPress: () => void; color?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={styles.headerButton}>
      <Icon name={name} size={ICON.bar} color={color ?? colors.accentText} weight={name.startsWith("chevron") ? "semibold" : "regular"} />
    </Pressable>
  );
}

/** What a header button's 44 pt square reaches past its symbol on each side. */
const BUTTON_INSET = (TAP - ICON.bar) / 2;

const styles = StyleSheet.create({
  monthHead: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  monthName: { flex: 1, minWidth: 0 },
  // The buttons keep their 44 pt squares without making the head taller; the last glyph ends at the card's padding.
  headerButtons: { flexDirection: "row", alignItems: "center", marginVertical: -BUTTON_INSET, marginRight: -BUTTON_INSET },
  headerButton: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
  headLegend: { marginRight: SPACE.l },
  todayButton: { height: TAP, paddingHorizontal: SPACE.s, justifyContent: "center" },
  todayLabel: { fontWeight: "600" },
});
