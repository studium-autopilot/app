import { parseIsoDate, type IsoDate } from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Card, MonthGrid, monthGridHeight, Pager, SPACE } from "../../ui";
import { Arrive } from "./Arrive";
import { dayLabel } from "./calendarModel";
import { lectureWeek, pageCount, pageStart } from "./calendarScale";
import type { Calendar } from "./useCalendar";
import type { CalendarPage } from "./useCalendarPage";
import { WeekStrip, weekStripHeight } from "./WeekStrip";

const MARGIN = 1;

/** The calendar at its zoom, a page per week or month, turned by a swipe. `height`: the canvas' on an iPad. */
export function CalendarPages({ calendar, page, height }: { calendar: Calendar; page: CalendarPage; height?: number }) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const { scale, selected, select } = page;
  const { today, entries, phases, events, itemsOn, study } = calendar;
  const weekName = useMemo(() => lectureWeek(study.calendar), [study.calendar]);
  const labelOf = (day: IsoDate) =>
    dayLabel(events, day, phases.phaseOn(day), itemsOn(day).timed.filter((item) => item.kind === "lecture").length);
  const monthOf = (index: number) => parseIsoDate(pageStart("month", index, today)) ?? { year: 2026, month: 1 };
  const heightOf = (index: number) => {
    if (height !== undefined) return height;
    if (scale === "week") return weekStripHeight(fontScale);
    const { year, month } = monthOf(index);
    return monthGridHeight(year, month, fontScale);
  };
  const render = (index: number) => {
    const start = pageStart(scale, index, today);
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
    return (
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
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.pages, { minHeight: width > 0 ? MARGIN : heightOf(page.page) }]}
    >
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
    </View>
  );
  // The week brings its own ground; the month lies on a card.
  if (scale === "week") return pages;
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
