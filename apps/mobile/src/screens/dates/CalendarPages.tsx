import { parseIsoDate, semesterOfDate, type IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Card,
  longDay,
  MonthGrid,
  monthGridHeight,
  Pager,
  plannerHeight,
  PlannerKey,
  plannerNames,
  SemesterPlanner,
  SPACE,
  useLayout,
} from "../../ui";
import { Arrive } from "./Arrive";
import { dayLabel } from "./calendarModel";
import { lectureWeek, pageCount, pageStart, semesterMonths } from "./calendarScale";
import type { Calendar } from "./useCalendar";
import type { CalendarPage } from "./useCalendarPage";
import { useWidthIn } from "./useWidthIn";
import { WeekCanvas } from "./WeekCanvas";
import { WeekStrip, weekStripHeight } from "./WeekStrip";

/** A day's line in the semester's sheet: on a phone, where all 31 stand over the bar; the least on an iPad. */
const PHONE_ROW = 19;
const LEAST_ROW = 20;
const MARGIN = 1;

/** The calendar at its zoom, a page per week, month or semester, turned by a swipe. `height`: the canvas' on an iPad. */
export function CalendarPages({ calendar, page, height }: { calendar: Calendar; page: CalendarPage; height?: number }) {
  const { regular } = useLayout();
  const { fontScale } = useWindowDimensions();
  const { scale, selected, select } = page;
  const { ref, onLayout, width } = useWidthIn(scale);
  const { today, entries, phases, events, itemsOn, study } = calendar;
  const weekName = useMemo(() => lectureWeek(study.calendar), [study.calendar]);
  const labelOf = (day: IsoDate) =>
    dayLabel(
      events,
      day,
      phases.phaseOn(day),
      itemsOn(day).timed.filter((item) => item.kind === "lecture").length,
      scale === "semester" ? longDay(day) : undefined,
    );
  const monthOf = (index: number) => parseIsoDate(pageStart("month", index, today)) ?? { year: 2026, month: 1 };
  const row = height === undefined ? PHONE_ROW * Math.min(fontScale, 1.4) : 0;
  const plannerRow =
    height === undefined ? row : Math.max(LEAST_ROW, Math.floor((height - plannerHeight(0, fontScale)) / 31));
  const heightOf = (index: number) => {
    if (scale === "semester") return plannerHeight(plannerRow, fontScale) + 2;
    if (height !== undefined) return height;
    if (scale === "week") return weekStripHeight(fontScale);
    const { year, month } = monthOf(index);
    return monthGridHeight(year, month, fontScale);
  };
  const render = (index: number) => {
    const start = pageStart(scale, index, today);
    if (scale === "semester")
      return (
        <SemesterPlanner
          months={semesterMonths(semesterOfDate(start))}
          entries={entries}
          today={today}
          phaseOn={phases.phaseOn}
          onSelect={page.open}
          dayLabel={labelOf}
          width={width}
          row={plannerRow}
        />
      );
    if (scale === "month")
      return (
        <MonthGrid
          {...monthOf(index)}
          today={today}
          selected={selected}
          entries={entries}
          onSelect={select}
          dayLabel={labelOf}
          phaseOn={phases.phaseOn}
          weekName={weekName}
          width={width}
          {...(height !== undefined ? { height } : {})}
        />
      );
    return height !== undefined ? (
      <WeekCanvas
        monday={start}
        calendar={calendar}
        selected={selected}
        onSelect={select}
        labelOf={labelOf}
        width={width}
        height={height}
      />
    ) : (
      <WeekStrip
        monday={start}
        selected={selected}
        today={today}
        itemsOn={itemsOn}
        onSelect={select}
        labelOf={labelOf}
      />
    );
  };
  // The page takes its height before its width is known, so nothing under it moves when it is drawn.
  const pages = (
    <View ref={ref} onLayout={onLayout} style={[styles.pages, { minHeight: width > 0 ? MARGIN : heightOf(page.page) }]}>
      {width > 0 ? (
        <Arrive id={scale} towards={page.towards} how="zoom">
          <Pager
            key={scale}
            count={pageCount(scale, today)}
            index={page.page}
            asked={page.asked}
            onIndex={page.swiped}
            width={width}
            heightOf={heightOf}
            renderPage={render}
          />
        </Arrive>
      ) : null}
      {/* Under the pages, as tall as its lines are at the student's text size: it says the same of every semester. */}
      {scale === "semester" && width > 0 && !plannerNames(width) ? <PlannerKey /> : null}
    </View>
  );
  // The semester's sheet and a phone's week bring their own ground; the month and an iPad's week lie on a card.
  if (scale === "semester" || (scale === "week" && !regular)) return pages;
  return (
    <Card flush style={styles.card}>
      {pages}
    </Card>
  );
}

const styles = StyleSheet.create({
  pages: { gap: SPACE.s },
  card: { flex: 1 },
});
