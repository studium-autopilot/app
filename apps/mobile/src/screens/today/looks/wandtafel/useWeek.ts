/** The week the board shows: the drawn day's, every day with its classes as `dayOf` words the drawn one. */
import { addDays, mondayOf, nextUp, weekday, type IsoDate, type NextItem } from "@studium-autopilot/core";
import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector } from "../../../../state/store";
import { useKindColour } from "../../../../ui";
import { useModuleColour } from "../../../model/modules";
import { blockOf } from "../blocks";
import type { Day } from "../dayTypes";
import { useOpenItem, useUnsure } from "../useDay";
import type { WeekDay } from "./cells";

export function useWeek(day: Day): readonly WeekDay[] {
  const { study, timetable, courseGroups } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, courseGroups: s.courseGroups }),
    shallowEqual,
  );
  const moduleColour = useModuleColour();
  const examColour = useKindColour()("exam");
  const open = useOpenItem();
  const monday = mondayOf(day.date);
  const { today } = day;
  const unsure = useUnsure(courseGroups, today);
  const found = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i);
      const next = nextUp(study, timetable, { date, minute: 0 }, unsure);
      const items = [...(next?.cancelled ?? []), ...(next?.lead ?? []), ...(next?.rest ?? [])];
      return { date, items: items.filter((item) => dateOf(item) === date) };
    });
  }, [study, timetable, unsure, monday]);
  const context = {
    catalog: study.catalog,
    today,
    minute: day.minute,
    moduleColour,
    examColour,
    open,
  };
  return found
    .filter(({ date, items }) => weekday(date) < 6 || items.length > 0 || date === day.date)
    .map(({ date, items }) => {
      const { free, holiday } = day.dayOf(date);
      // The drawn day as the page has it: the top of the board and the week must never disagree.
      const blocks =
        date === day.date
          ? day.blocks
          : items.map((item) => blockOf(item, context)).sort((a, b) => a.start - b.start || a.end - b.end);
      return { date, blocks, free: holiday ?? (free ? "frei" : null) };
    });
}

const dateOf = (item: NextItem): IsoDate => (item.kind === "exam" ? item.exam.date : item.session.date);
