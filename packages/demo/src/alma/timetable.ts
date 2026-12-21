/**
 * The demo student's Alma timetable export, in the shape Alma writes it (`packages/uni/fixtures/ilias-markup.md`, calendar
 * feeds): one VEVENT per weekly date with a local-time UNTIL and BYDAY, the course type in CATEGORIES, titles with the module
 * code but no kind, the course page as URL. Lectures, exercises (S100's and B180's beside the central data's Tutorium groups
 * of those modules), a seminar and a Ringvorlesung of no module (Alma lists it without a code) run from four weeks before the shown
 * week to seven weeks after it, within the semester's lecture period as Alma's export does: from the end of lectures the week is
 * empty and Heute shows the exam season (`-saDate`, docs/demo.md). A rule starts and ends on a teaching day and leaves out the
 * dates in a break or on a day off as EXDATEs, so the Christmas break is a week without sessions: Alma's feed of 03.11.2026
 * lists every date from 23.12. to 06.01. so (no weekday off fell in its weeks). In revision 2 (the default) the B180 lecture is
 * cancelled in the shown week (EXDATE) and the E230 lecture moves to another room (a RECURRENCE-ID override; how Alma writes a
 * single moved date is unverified), so the week grid shows both exceptions, unless that week falls into the break; revision 1
 * has neither, so a fresh demo's first refresh, which publishes revision 2, finds them as changes (`DEMO_EXCEPTIONS`; the edge
 * case adds its own, `edge/alma.ts`).
 */
import {
  addDays,
  compareText,
  isTeachingDayIn,
  publishedCalendar,
  semesterDates,
  semesterOfDate,
  seriesDates,
  type IsoDate,
} from "@studium-autopilot/core";
import { icsLocal, type DemoDay } from "../dates";
import type { DocumentRevision } from "../documents/files";
import { BERLIN_ZONE, icsCalendar, icsText, vevent } from "../ics";

/** One weekly session series of the feed. */
export interface AlmaSeries {
  uid: string;
  summary: string;
  /** Alma's course type. */
  category: string;
  /** 1 = Monday. */
  weekday: number;
  startMinute: number;
  endMinute: number;
  room: string;
}

const SERIES: readonly AlmaSeries[] = [
  {
    uid: "s100-v",
    summary: "S100 Mathematische Methoden der Wirtschaftswissenschaft",
    category: "Vorlesung",
    weekday: 1,
    startMinute: 600,
    endMinute: 720,
    room: "Kupferbau, Hörsaal 21",
  },
  {
    uid: "b290-s",
    summary: "B290 Global Strategy",
    category: "Seminar",
    weekday: 1,
    startMinute: 840,
    endMinute: 960,
    room: "Brechtbau, Raum 037",
  },
  {
    uid: "b180-v",
    summary: "B180 Jahresabschluss",
    category: "Vorlesung",
    weekday: 2,
    startMinute: 480,
    endMinute: 600,
    room: "Neue Aula, Audimax",
  },
  {
    uid: "e210-v",
    summary: "E210 Microeconomics II",
    category: "Vorlesung",
    weekday: 2,
    startMinute: 840,
    endMinute: 960,
    room: "Kupferbau, Hörsaal 23",
  },
  {
    uid: "e230-v",
    summary: "E230 Macroeconomics II",
    category: "Vorlesung",
    weekday: 3,
    startMinute: 600,
    endMinute: 720,
    room: "Neue Aula, Hörsaal 10",
  },
  {
    uid: "s100-u",
    summary: "S100 Übung zu Mathematische Methoden der Wirtschaftswissenschaft",
    category: "Übung",
    weekday: 3,
    startMinute: 840,
    endMinute: 960,
    room: "Neue Aula, Hörsaal 9",
  },
  {
    uid: "s220-v",
    summary: "S220 Quantitative Methods",
    category: "Vorlesung",
    weekday: 4,
    startMinute: 480,
    endMinute: 600,
    room: "Kupferbau, Hörsaal 21",
  },
  {
    uid: "b180-u",
    summary: "B180 Übung zum Jahresabschluss",
    category: "Übung",
    weekday: 4,
    startMinute: 600,
    endMinute: 720,
    room: "Kupferbau, Hörsaal 22",
  },
  {
    uid: "e210-u",
    summary: "E210 Exercise Microeconomics II",
    category: "Übung",
    weekday: 5,
    startMinute: 600,
    endMinute: 720,
    room: "Neue Aula, Hörsaal 10",
  },
  {
    uid: "ring-v",
    summary: "Ringvorlesung Nachhaltigkeit",
    category: "Vorlesung",
    weekday: 5,
    startMinute: 960,
    endMinute: 1080,
    room: "Kupferbau, Hörsaal 22",
  },
];

const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const WEEKS_BEFORE = 4;
const WEEKS = 12;

/**
 * A change of one series in the shown week, in one revision: a date left out (EXDATE), moved (a RECURRENCE-ID override, to
 * another room or time) or added (a single event of its own beside the rule, on another weekday or at another time).
 */
export interface AlmaException {
  uid: string;
  revision: DocumentRevision;
  kind: "cancelled" | "moved" | "added";
  /** "added": the day in the shown week (1 = Monday). */
  weekday?: number;
  startMinute?: number;
  endMinute?: number;
  room?: string;
}

/** The normal demo's: revision 2 cancels the B180 lecture and moves the E230 lecture to another room. */
export const DEMO_EXCEPTIONS: readonly AlmaException[] = [
  { uid: "b180-v", revision: 2, kind: "cancelled" },
  { uid: "e230-v", revision: 2, kind: "moved", room: "Kupferbau, Hörsaal 25" },
];
const HEADER = ["PRODID:-//HISinOne - HIS eG//iCal4j 3.0.6//EN", "VERSION:2.0", "CALSCALE:GREGORIAN"];

/** `extra`: series after the demo's own (the worst case's, `worst.ts`); `exceptions`: the shown week's changes by revision. */
export function almaTimetableFeed(
  day: DemoDay,
  revision: DocumentRevision = 2,
  extra: readonly AlmaSeries[] = [],
  exceptions: readonly AlmaException[] = DEMO_EXCEPTIONS,
): string {
  const stamp = `${day.today.replace(/-/g, "")}T050000Z`;
  const events: string[][] = [];
  const lectures = semesterDates(publishedCalendar(), semesterOfDate(day.week));
  const teaching = (date: IsoDate) => isTeachingDayIn(lectures, date);
  [...SERIES, ...extra].forEach((series, index) => {
    let first = addDays(day.week, -7 * WEEKS_BEFORE + series.weekday - 1);
    let last = addDays(first, 7 * (WEEKS - 1));
    while (first <= last && !teaching(first)) first = addDays(first, 7);
    while (last >= first && !teaching(last)) last = addDays(last, -7);
    if (last < first) return;
    const thisWeek = addDays(day.week, series.weekday - 1);
    const inWeek = first <= thisWeek && thisWeek <= last && teaching(thisWeek);
    const here = exceptions.filter((e) => e.uid === series.uid && e.revision === revision && inWeek);
    const free = seriesDates(
      { from: first, until: last, weekday: series.weekday, everyWeeks: 1 },
      (date) => !teaching(date),
    );
    const excluded = [...free, ...(here.some((e) => e.kind === "cancelled") ? [thisWeek] : [])].sort(compareText);
    const common = [
      `CATEGORIES:${icsText(series.category)}`,
      `URL:https://alma.uni-tuebingen.de:443/alma/pages/startFlow.xhtml?_flowId=detailView-flow&unitId=${900001 + index}&periodId=999`,
    ];
    events.push(
      vevent([
        `DTSTAMP:${stamp}`,
        `DTSTART;TZID=Europe/Berlin:${icsLocal(first, series.startMinute)}`,
        `DTEND;TZID=Europe/Berlin:${icsLocal(first, series.endMinute)}`,
        `SUMMARY:${icsText(series.summary)}`,
        `UID:${series.uid}@alma.demo`,
        `RRULE:FREQ=WEEKLY;UNTIL=${icsLocal(last, series.endMinute)};INTERVAL=1;BYDAY=${BYDAY[series.weekday - 1] ?? "MO"}`,
        `LOCATION:${icsText(series.room)}`,
        ...common,
        ...(excluded.length
          ? [`EXDATE;TZID=Europe/Berlin:${excluded.map((date) => icsLocal(date, series.startMinute)).join(",")}`]
          : []),
      ]),
    );
    for (const change of here.filter((e) => e.kind === "moved")) {
      events.push(
        vevent([
          `DTSTAMP:${stamp}`,
          `RECURRENCE-ID;TZID=Europe/Berlin:${icsLocal(thisWeek, series.startMinute)}`,
          `DTSTART;TZID=Europe/Berlin:${icsLocal(thisWeek, change.startMinute ?? series.startMinute)}`,
          `DTEND;TZID=Europe/Berlin:${icsLocal(thisWeek, change.endMinute ?? series.endMinute)}`,
          `SUMMARY:${icsText(series.summary)}`,
          `UID:${series.uid}@alma.demo`,
          `LOCATION:${icsText(change.room ?? series.room)}`,
          ...common,
        ]),
      );
    }
    for (const change of here.filter((e) => e.kind === "added")) {
      const date = addDays(day.week, (change.weekday ?? series.weekday) - 1);
      if (!teaching(date)) continue;
      events.push(
        vevent([
          `DTSTAMP:${stamp}`,
          `DTSTART;TZID=Europe/Berlin:${icsLocal(date, change.startMinute ?? series.startMinute)}`,
          `DTEND;TZID=Europe/Berlin:${icsLocal(date, change.endMinute ?? series.endMinute)}`,
          `SUMMARY:${icsText(series.summary)}`,
          `UID:${series.uid}-${date.replace(/-/g, "")}@alma.demo`,
          `LOCATION:${icsText(change.room ?? series.room)}`,
          ...common,
        ]),
      );
    }
  });
  return icsCalendar(HEADER, [BERLIN_ZONE, ...events]);
}

/** Alma's answer to a link it doesn't know (measured 09.11.2026): the calendar with its zone and no event. */
export function almaEmptyFeed(): string {
  return icsCalendar(HEADER, [BERLIN_ZONE]);
}
