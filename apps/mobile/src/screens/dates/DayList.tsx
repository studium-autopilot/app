import type { IsoDate } from "@studium-autopilot/core";
import { View } from "react-native";
import { count, EmptyState, joinParts, RowGroup, shortDate, useLayout } from "../../ui";
import { dateKey } from "./calendarDates";
import { eventsOn, minuteOn } from "./calendarModel";
import { DateLine } from "./DateLine";
import { lectureFreeWord } from "./dayPhases";
import { LectureRow } from "./LectureRow";
import type { Calendar } from "./useCalendar";

/** The chosen day under the month: its dates and lectures in one order by time, what has none first. */
export function DayList({ day, calendar }: { day: IsoDate; calendar: Calendar }) {
  const { pad } = useLayout();
  const { events, today, phases, study, lecturesOn, hiddenOn } = calendar;
  const dates = eventsOn(events, day);
  const hidden = hiddenOn(day);
  // A lecture stands before a date at the same minute.
  const rows = [
    ...lecturesOn(day).map((lecture) => ({
      minute: lecture.session.startMinute,
      node: (
        <LectureRow
          key={`${lecture.ids[0]}@${lecture.session.startMinute}`}
          lecture={lecture}
          catalog={study.catalog}
        />
      ),
    })),
    ...dates.map((date) => ({
      minute: minuteOn(date, day),
      node: (
        <View key={dateKey(date)} style={{ paddingHorizontal: pad }}>
          <DateLine date={date} day={day} calendar={calendar} counted={false} />
        </View>
      ),
    })),
  ].sort((a, b) => a.minute - b.minute);
  return (
    <RowGroup label={joinParts(day === today && "Heute", shortDate(day, today), lectureFreeWord(day, dates, phases))}>
      {rows.length ? (
        rows.map(({ node }) => node)
      ) : (
        <View style={{ paddingHorizontal: pad }}>
          <EmptyState
            text={
              hidden
                ? `Keine Pflichttermine an diesem Tag, ${count(hidden, "freiwilliger", "freiwillige").replace(" ", "\u00a0")} ausgeblendet.`
                : "Keine Termine an diesem Tag."
            }
          />
        </View>
      )}
    </RowGroup>
  );
}
