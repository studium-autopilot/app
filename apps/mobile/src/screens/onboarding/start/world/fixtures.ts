/** For tests: an invented week of lectures in real semesters, and the road it makes. */
import { bundledCatalog, publishedCalendar, type Session, type Timetable } from "@studium-autopilot/core";
import { buildRoad, type RoadInput } from "./buildRoad";

const hour = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export const session = (seriesId: string, date: string, from: string, to: string, more: Partial<Session> = {}) => ({
  ...{ seriesId, date, startMinute: hour(from), endMinute: hour(to), room: "HS 21", online: false },
  ...{ status: "normal" as const, ...more },
});

const series = (id: string, kind: "lecture" | "exercise", title: string) => ({
  ...{ id, kind, title, source: "central" as const, semester: "WS 2026/27" },
});

/** Wednesday 11 November 2026, and the lectures of its week and the next. */
export const TODAY = "2026-11-11";
export const timetable: Timetable = {
  series: [
    series("beispiel", "lecture", "Beispielkunde"),
    series("muster", "exercise", "Musterlehre"),
    series("probe", "lecture", "Probenwesen"),
  ],
  sessions: [0, 7].flatMap((later) => {
    const day = (date: number) => `2026-11-${String(date + later).padStart(2, "0")}`;
    return [
      session("beispiel", day(9), "08:15", "09:45"),
      session("muster", day(10), "12:15", "13:45"),
      session("probe", day(12), "10:15", "11:45"),
      session("muster", day(13), "14:15", "15:45"),
    ];
  }),
};

export const road = (more: Partial<RoadInput> = {}) =>
  buildRoad({
    ...{ calendar: publishedCalendar(), catalog: bundledCatalog(), today: TODAY, minute: 600, timetable },
    ...{ modules: [], column: 68, hour: 38, pixel: 1 / 3 },
    ...more,
  });
