import { doneWithTwin, examOverview, semesterDates, semesterOfDate, type IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector, type DatesView } from "../../state/store";
import { useNow } from "../model/useNow";
import { calendarDates, isRequired, type CalendarDate } from "./calendarDates";
import { eventsOn, monthEntries } from "./calendarModel";
import { dayLectures, type DayLecture } from "./dayLectures";
import { dayPhases, isPhase } from "./dayPhases";
import { missingGroups, myGroupLabel } from "./groups";
import { registrationChecklist } from "./registrationChecklist";

/** Everything Termine draws, for either side of its switch, worked out once for the month and every list. */
export function useCalendar(view: DatesView) {
  const { study, timetable, courseGroups, enrollments } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, courseGroups: s.courseGroups, enrollments: s.enrollments }),
    shallowEqual,
  );
  const { today } = useNow();
  const semester = semesterOfDate(today);
  const semesterStart = semesterDates(study.calendar, semester).start;
  const all = useMemo(() => calendarDates(study, today), [study, today]);
  const events = useMemo(() => (view === "all" ? all : all.filter(isRequired)), [all, view]);
  const phases = useMemo(() => dayPhases(all, study.calendar), [all, study.calendar]);
  const entries = useMemo(() => monthEntries(events, study, today), [events, study, today]);
  const done = useMemo(() => {
    // A phase isn't ticked off: one ticked before it was a phase still reads as running.
    const ticked = doneWithTwin(all, study.eventStates);
    return (date: CalendarDate) => !isPhase(date) && ticked(date);
  }, [all, study.eventStates]);
  const lecturesOn = useMemo(() => {
    const missing = missingGroups(courseGroups, semester);
    const days = new Map<IsoDate, readonly DayLecture[]>();
    return (day: IsoDate) => {
      const known = days.get(day) ?? dayLectures(timetable, missing, day, phases.lectureFree(day) !== null);
      days.set(day, known);
      return known;
    };
  }, [timetable, courseGroups, semester, phases]);
  const checklist = useMemo(
    () => registrationChecklist(study, examOverview(study, today), today, enrollments),
    [study, today, enrollments],
  );
  const groupOf = (date: CalendarDate) =>
    date.window ? myGroupLabel(timetable.series, semester, date.window.event) : null;
  return {
    study,
    today,
    semesterStart,
    all,
    events,
    entries,
    phases,
    lecturesOn,
    checklist,
    done,
    groupOf,
    /** Asks nothing of the student any more: they are in, or ticked it. */
    settled: (date: CalendarDate) => Boolean(date.window?.registered) || groupOf(date) !== null || done(date),
    /** Optional dates "Pflicht" leaves out of the day. */
    hiddenOn: (day: IsoDate) => eventsOn(all, day).length - eventsOn(events, day).length,
  };
}

export type Calendar = ReturnType<typeof useCalendar>;
