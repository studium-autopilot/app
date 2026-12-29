import { addDays, parseIsoDate, semesterOfDate, type IsoDate, type SemesterCalendar } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useActions, useSnapshotSelector, type DatesScale } from "../../state/store";
import { useNow } from "../model/useNow";
import { dayOnPage, lecturePeriod, pageCount, pageOf, scaleTitle, semesterPlace, withinReach } from "./calendarScale";

const ZOOM: Readonly<Record<DatesScale, number>> = { week: 0, month: 1, semester: 2 };

/**
 * What Termine shows: one chosen day and a zoom. The page in sight, its title and every list follow from the two, so turning a
 * page, tapping a day and "Heute" can't disagree.
 */
export function useCalendarPage(calendar: SemesterCalendar) {
  const stored = useSnapshotSelector((s) => s.settings.datesScale);
  const actions = useActions();
  const { today } = useNow();
  // A link to the open registrations needs their list, which the semester's sheet doesn't have.
  const { ab } = useLocalSearchParams<{ ab?: string }>();
  const [linked, setLinked] = useState(ab);
  const [scale, setScale] = useState<DatesScale>(ab ? "week" : stored);
  if (ab !== linked) {
    setLinked(ab);
    if (ab && scale === "semester") setScale("week");
  }
  const [selected, setSelected] = useState<IsoDate>(today);
  /** Where the shown day or zoom came from: 1 later or closer, -1 earlier or wider. */
  const [towards, setTowards] = useState(0);
  const select = (day: IsoDate) => {
    setTowards(day < selected ? -1 : 1);
    setSelected(withinReach(day, today));
  };
  const zoom = (next: DatesScale) => {
    setTowards(ZOOM[scale] - ZOOM[next]);
    setScale(next);
    void actions.settings.setDatesScale(next);
  };
  const page = pageOf(scale, selected, today);
  const turn = (to: number) => {
    const there = Math.min(pageCount(scale, today) - 1, Math.max(0, to));
    if (there !== page) select(dayOnPage(scale, there, { selected, today, calendar }));
  };
  const { year, month } = parseIsoDate(selected) ?? { year: 2026, month: 1 };
  return {
    scale,
    zoom,
    selected,
    select,
    towards,
    page,
    turn,
    year,
    month,
    semester: semesterOfDate(selected),
    step: (by: -1 | 1) => turn(page + by),
    stepDay: (by: -1 | 1) => select(addDays(selected, by)),
    title: (full: boolean) => scaleTitle(scale, selected, today, full),
    place: scale === "semester" ? lecturePeriod(calendar, selected, today) : semesterPlace(calendar, selected),
    away: selected !== today,
    toToday: () => select(today),
    /** A day of the semester's sheet opens in its week. */
    open: (day: IsoDate) => {
      setSelected(withinReach(day, today));
      zoom("week");
    },
  };
}

export type CalendarPage = ReturnType<typeof useCalendarPage>;
