import { doneWithTwin, examOverview, semesterOfDate, type IsoDate } from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { View, type HostInstance } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { loginLock } from "../../runtime/loginLock";
import {
  count,
  dayMonth,
  DenseRow,
  EmptyState,
  joinParts,
  LockCard,
  RowGroup,
  Section,
  shortDate,
  SPACE,
  useLayout,
} from "../../ui";
import { planElsewhere } from "../model/planElsewhere";
import { ElsewhereNote } from "../shared/ElsewhereNote";
import { EventRow } from "../shared/EventRow";
import { dateKey, type CalendarDate } from "./calendarDates";
import { closesToday, eventsAfter, eventsBefore, eventsOn, minuteOn, newDay, openWindows } from "./calendarModel";
import type { DayLecture } from "./dayLectures";
import { isPhase, lectureFreeWord, type DayPhases } from "./dayPhases";
import { myGroupLabel } from "./groups";
import { LectureRow } from "./LectureRow";
import { registrationChecklist } from "./registrationChecklist";
import { rowLink } from "./windowLink";
import { WindowRow } from "./WindowRow";

/** "Später" shows this many until the student opens the rest. */
const LATER = 8;

/** Termine's lists under the month: the selected day with its lectures, "Läuft", "Später" and "Vergangen" (`CalendarScreen`). */
export function DateLists({
  all,
  events,
  selected,
  today,
  semesterStart,
  phases,
  lectures,
  windowPlace,
}: {
  /** Every date, and those the switch "Pflicht | Alles" shows. */
  all: readonly CalendarDate[];
  events: readonly CalendarDate[];
  selected: IsoDate;
  today: IsoDate;
  semesterStart: IsoDate;
  phases: DayPhases;
  /** The selected day's. */
  lectures: readonly DayLecture[];
  /** Where a link to the registrations leads (`useWindowFocus`). */
  windowPlace: { ref: (view: HostInstance | null) => void; onLayout: () => void };
}) {
  const { study, uniLogin, timetable, enrollments } = useSnapshotSelector(
    (s) => ({
      study: s.study,
      uniLogin: s.connections.uniLogin,
      timetable: s.timetable,
      enrollments: s.enrollments,
    }),
    shallowEqual,
  );
  const { regular, pad } = useLayout();
  // A phone's rows: about 48 pt, states as coloured words, so the day's list starts on the first screen under the month.
  const compact = !regular;
  const semester = semesterOfDate(today);
  const [allLater, setAllLater] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const ofDay = eventsOn(events, selected);
  // A phase isn't ticked off: one ticked before it was a phase still reads as running. One submission is one tick (`doneWithTwin`).
  const ticked = useMemo(() => doneWithTwin(all, study.eventStates), [all, study.eventStates]);
  const done = (event: CalendarDate) => !isPhase(event) && ticked(event);
  const groupOf = (date: CalendarDate) =>
    date.window ? myGroupLabel(timetable.series, semester, date.window.event) : null;
  const settled = (date: CalendarDate) => Boolean(date.window?.registered) || groupOf(date) !== null || done(date);
  const running = openWindows(events, today, selected, settled, semesterStart);
  const checklist = useMemo(
    () => registrationChecklist(study, examOverview(study, today), today, enrollments),
    [study, today, enrollments],
  );
  // With a day before a window's opening selected, the window stands under "Läuft" alone.
  const after = eventsAfter(events, selected).filter((event) => !running.includes(event));
  const later = allLater ? after : after.slice(0, LATER);
  const past = useMemo(() => eventsBefore(events, today, semesterStart), [events, today, semesterStart]);
  const lock = loginLock(uniLogin);

  const row = (event: CalendarDate, place: { day?: "first" | "same"; ended?: boolean; underDay?: IsoDate }) =>
    event.window ? (
      <WindowRow
        key={dateKey(event)}
        date={{ ...event, window: event.window }}
        today={today}
        group={groupOf(event)}
        settled={settled(event)}
        link={settled(event) ? null : rowLink(event, event.window, checklist)}
        {...place}
      />
    ) : (
      <EventRow key={dateKey(event)} event={event} today={today} done={done(event)} compact={compact} {...place} />
    );

  // The day's dates and lectures in one order, by time: what has none first, a lecture before a date at the same minute.
  const dayRows = [
    ...lectures.map((lecture) => ({
      minute: lecture.session.startMinute,
      node: (
        <LectureRow
          key={`${lecture.ids[0]}@${lecture.session.startMinute}`}
          lecture={lecture}
          catalog={study.catalog}
        />
      ),
    })),
    ...ofDay.map((event) => ({ minute: minuteOn(event, selected), node: row(event, { underDay: selected }) })),
  ].sort((a, b) => a.minute - b.minute);
  const hiddenToday = eventsOn(all, selected).length - ofDay.length;
  // What closes today stands in the day's list, not under "Läuft": a link to the registrations then leads to the day.
  const focusDay = selected === today && ofDay.some((event) => closesToday(event, today));

  const day = (
    // The day as Mensa's and the lists' heads write it ("Heute · Mo 16.11."): the long form stood alone among them.
    <View style={{ gap: SPACE.s }} {...(focusDay ? windowPlace : {})}>
      <RowGroup
        label={joinParts(
          selected === today && "Heute",
          shortDate(selected, today),
          lectureFreeWord(selected, ofDay, phases),
        )}
      >
        {dayRows.length ? (
          dayRows.map(({ node }) => node)
        ) : (
          <View style={{ paddingHorizontal: pad }}>
            <EmptyState
              text={
                hiddenToday
                  ? `Keine Pflichttermine an diesem Tag, ${count(hiddenToday, "freiwilliger", "freiwillige").replace(" ", "\u00a0")} ausgeblendet.`
                  : "Keine Termine an diesem Tag."
              }
            />
          </View>
        )}
      </RowGroup>
      <ElsewhereNote place="day" inset />
    </View>
  );

  // One column on every device, as Obsidian's page (Philip, 11.11.: no split on the iPad): the selected day right under the
  // month, then "Später". The lock card comes last: between the month and the day it pushed the list below the first screen.
  return (
    <Section sections>
      {day}
      {running.length ? (
        <View {...(focusDay ? {} : windowPlace)}>
          <RowGroup label={joinParts("Läuft", count(running.length, "Termin", "Termine"))}>
            {running.map((event, i) => row(event, { day: newDay(running, i, true) ? "first" : "same", ended: true }))}
          </RowGroup>
        </View>
      ) : null}
      {after.length ? (
        <RowGroup label={joinParts("Später", count(after.length, "Termin", "Termine"))}>
          {later.map((event, i) => row(event, { day: newDay(later, i) ? "first" : "same" }))}
          {after.length > LATER ? (
            <DenseRow
              title={
                allLater
                  ? "Weniger zeigen"
                  : `${count(after.length - LATER, "weiterer Termin", "weitere Termine")} zeigen`
              }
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
            ? past.map((event, i) => row(event, { day: newDay(past, i, true) ? "first" : "same", ended: true }))
            : null}
        </RowGroup>
      ) : null}
      {lock ? (
        <LockCard
          lock={lock}
          title="Abgaben aus ILIAS"
          text={
            planElsewhere(study.catalog).documents
              ? "Mit deinem Uni-Login kommen die Abgabetermine der Kurse dazu, die in ILIAS sind."
              : "Mit deinem Uni-Login kommen die Abgabetermine deiner Kurse dazu."
          }
        />
      ) : null}
    </Section>
  );
}
