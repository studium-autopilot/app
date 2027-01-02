import {
  addDays,
  dashboardTiles,
  planWeek,
  weekGrid,
  type GridItem,
  type IsoDate,
  type StudyData,
  type Timetable,
} from "@studium-autopilot/core";
import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector } from "../../../../state/store";
import { moduleShort } from "../../../model/modules";
import { useNow } from "../../../model/useNow";
import { weekFacts, type WeekFacts } from "./weekFacts";

/** What the app itself has of the student by now, which is what Heute shows. */
export interface Heute {
  study: StudyData;
  timetable: Timetable;
  flags: readonly { date: IsoDate; kind: "deadline" | "exam"; minute: number }[];
  facts: WeekFacts;
}

/** Where a flag stands on its day when nothing says at what time. */
const NOON = 720;
const MORNING = 600;

export function useHeute(): Heute {
  const { study, timetable } = useSnapshotSelector((s) => ({ study: s.study, timetable: s.timetable }), shallowEqual);
  const { today, now } = useNow();
  return useMemo(() => {
    const { nextDeadline: due, nextExams } = dashboardTiles(study, today);
    const [exam] = nextExams;
    const { monday } = planWeek(today);
    const near = due && due.keyDate <= addDays(monday, 4);
    const nameOf = (item: GridItem) => (item.moduleCode ? moduleShort(study.catalog, item.moduleCode) : item.title);
    return {
      ...{ study, timetable },
      flags: [
        ...(due ? [{ date: due.keyDate, kind: "deadline" as const, minute: due.event.startMinute ?? NOON }] : []),
        ...(exam ? [{ date: exam.date, kind: "exam" as const, minute: exam.startMinute ?? MORNING }] : []),
      ],
      facts: weekFacts({
        ...{ grid: weekGrid(timetable, study.calendar, monday, now), nameOf, now },
        due: near ? { date: due.keyDate, title: due.event.title } : null,
      }),
    };
  }, [study, timetable, today, now]);
}
