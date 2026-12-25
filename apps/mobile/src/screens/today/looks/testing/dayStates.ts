/**
 * Test support, imported only by tests: Heute at every moment a design has to draw, from an invented student's data through
 * `dayOf`. A design's render test runs over all of `dayStates()`.
 */
import type { CourseSeries, IsoDate, Session, StudyData, StudyEvent } from "@studium-autopilot/core";
import { examOn, GENERAL, registrationStudy, running } from "../../../dates/testing/registrationStudy";
import { ON_FIELD } from "../../../../ui/tokens";
import { dayOf, type DayInput } from "../day";
import type { Day } from "../dayTypes";

export const opened: string[] = [];
const opens = (what: string) => () => void opened.push(what);

const course = (id: string, moduleCode: string, over: Partial<CourseSeries> = {}): CourseSeries => ({
  id,
  source: "alma",
  moduleCode,
  kind: "lecture",
  title: id,
  semester: "WS 2026/27",
  ...over,
});

export const lesson = (
  seriesId: string,
  date: IsoDate,
  from: number,
  to: number,
  over: Partial<Session> = {},
): Session => ({
  seriesId,
  date,
  startMinute: from,
  endMinute: to,
  room: "Kupferbau, Hörsaal 21",
  online: false,
  status: "normal",
  ...over,
});

const at = (hour: number, minute = 0) => hour * 60 + minute;

/** Tuesday 17.11.: law falls out at 8, maths moved to another room at 10, micro at 12, four tutorials at 14, one of them cancelled. */
export const SERIES = [
  course("law", "B180"),
  course("math", "S100"),
  course("micro", "E210"),
  course("mathGroup", "S100", { kind: "tutorial", group: "4" }),
  course("microGroup", "E210", { kind: "tutorial", group: "2" }),
];
const SESSIONS = [
  lesson("law", "2026-11-17", at(8), at(10), { status: "cancelled", cancelledBy: "source" }),
  lesson("math", "2026-11-17", at(10), at(12), {
    status: "changed",
    room: "Kupferbau, Hörsaal 25",
    usual: { room: "Neue Aula, Hörsaal 10", startMinute: at(10), endMinute: at(12) },
  }),
  lesson("micro", "2026-11-17", at(12, 15), at(13, 45), { room: "Brechtbau, Raum 037" }),
  lesson("mathGroup", "2026-11-17", at(14, 15), at(15, 45), { status: "cancelled", cancelledBy: "source" }),
  lesson("microGroup", "2026-11-17", at(14, 15), at(15, 45)),
  lesson("law", "2026-11-19", at(8), at(10)),
  lesson("math", "2027-01-07", at(8), at(10)),
  lesson("law", "2027-01-14", at(10), at(12)),
];

export const SHEET: StudyEvent = {
  ...examOn("S100", "2026-11-18"),
  id: "ilias:sheet",
  source: "ilias",
  category: "deadline",
  title: "Abgabe Übungsblatt 4",
  startMinute: at(12),
};
/** Known from the chat only, its day a guess. */
export const GUESSED: StudyEvent = { ...SHEET, estimated: true, unofficial: true };
export const TEST = examOn("S100", "2026-11-18", {
  id: "central:s100-test",
  title: "Zwischentest 3 S100",
  interimTest: true,
  startMinute: at(17),
  endMinute: at(18),
});
export const EXAM = examOn("B180", "2027-01-30", { startMinute: at(12), endMinute: at(13, 30) });

export const LOADED: DayInput["missing"] = {
  dates: false,
  central: false,
  timetable: false,
  ilias: false,
  login: true,
};

/** The invented student at a moment; `over` changes what it is about. */
export function inputAt(today: IsoDate, minute: number, over: Partial<DayInput> = {}): DayInput {
  return {
    study: registrationStudy([running("B180"), running("S100"), running("E210")], [GENERAL, SHEET, EXAM]),
    timetable: { series: SERIES, sessions: SESSIONS },
    today,
    minute,
    unsure: new Map(),
    changes: [],
    iliasChanges: 0,
    newDocuments: 0,
    cards: 0,
    plan: { today: [], spent: 0 },
    enrollments: null,
    missing: LOADED,
    login: null,
    age: null,
    moduleColour: () => ON_FIELD.amber,
    examColour: ON_FIELD.print,
    links: {
      item: (item) => void opened.push(item.kind === "exam" ? item.exam.event.id : item.series.id),
      exam: (id) => void opened.push(id),
      event: (id) => void opened.push(id),
      changes: opens("changes"),
      documents: opens("documents"),
      exams: opens("exams"),
      registration: opens("registration"),
      plan: opens("plan"),
      cards: opens("cards"),
    },
    ...over,
  };
}

const change = (seriesId: string, moduleCode: string, date: IsoDate, over: object) =>
  ({
    id: `${seriesId}${date}`,
    seriesId,
    moduleCode,
    courseKind: "lecture",
    date,
    room: false,
    time: false,
    after: { startMinute: at(8), endMinute: at(10) },
    ...over,
  }) as unknown as DayInput["changes"][number];

/** Three changes of the timetable: one on two days, one weeks away. */
export const CHANGES: DayInput["changes"] = [
  change("law", "B180", "2026-11-17", { kind: "cancelled" }),
  change("math", "S100", "2026-11-18", {
    kind: "moved",
    room: true,
    after: { startMinute: at(10), endMinute: at(12), room: "Hörsaal 25" },
  }),
  change("math", "S100", "2026-11-25", {
    kind: "moved",
    room: true,
    after: { startMinute: at(10), endMinute: at(12), room: "Hörsaal 25" },
  }),
  change("micro", "E210", "2027-01-07", { kind: "cancelled" }),
];

const TUESDAY = "2026-11-17";
const busy: Partial<DayInput> = {
  changes: CHANGES,
  iliasChanges: 2,
  newDocuments: 7,
  cards: 13,
  plan: { today: [{ minutes: 90 }, { minutes: 65 }], spent: 25 },
};
const empty: Partial<DayInput> = {
  timetable: { series: [], sessions: [] },
  study: registrationStudy([], []),
};
const login: NonNullable<Day["login"]> = {
  refused: false,
  text: "Dann stehen hier deine Vorlesungen, Abgaben und Unterlagen.",
  button: "Uni-Login eintragen",
  open: opens("login"),
  later: opens("later"),
};
const otherProgramme = (study: StudyData): StudyData => ({
  ...study,
  profile: { ...study.profile, programme: "other" },
});

/** Every state by name; the names are what a failing test says. */
export function dayStates(): Record<string, Day> {
  const inputs: Record<string, DayInput> = {
    "a class runs, everything is new": inputAt(TUESDAY, at(11), busy),
    "the first class is an hour away, one fell out": inputAt(TUESDAY, at(7), busy),
    "the student's group isn't known": inputAt(TUESDAY, at(14), {
      ...busy,
      unsure: new Map([
        ["mathGroup", "math"],
        ["microGroup", "micro"],
      ]),
    }),
    "the evening before": inputAt("2026-11-16", at(20), busy),
    "days without a class": inputAt("2026-11-14", at(11), busy),
    "the Christmas break": inputAt("2026-12-24", at(10), busy),
    "between two semesters": inputAt("2026-08-20", at(10), {
      timetable: { series: SERIES, sessions: SESSIONS },
    }),
    "an exam today": inputAt("2027-01-30", at(8), busy),
    "a test tomorrow, and a deadline from the chat": inputAt(TUESDAY, at(11), {
      ...busy,
      study: registrationStudy([running("B180"), running("S100")], [GUESSED, TEST, EXAM]),
    }),
    "the next room lies outside the lecture halls": inputAt(TUESDAY, at(11), {
      ...busy,
      timetable: {
        series: SERIES,
        sessions: SESSIONS.map((session) => ({
          ...session,
          room: "Hörsaal 0.02 (Altes Lager - AL (Haus am Obertor))",
        })),
      },
    }),
    "an exam runs, and nobody published its end": inputAt("2027-01-30", at(12, 30), {
      ...busy,
      study: registrationStudy([running("B180")], [examOn("B180", "2027-01-30", { startMinute: at(12) })]),
    }),
    "the registration closes soon": inputAt("2027-01-14", at(8), busy),
    "nothing new, nothing due": inputAt(TUESDAY, at(11), {
      study: registrationStudy([running("S100")], []),
    }),
    "old data after a failed refresh": inputAt(TUESDAY, at(11), {
      ...busy,
      age: { text: "Keine Verbindung · Stand 08:12", warn: true },
    }),
    "a new student without a login": inputAt(TUESDAY, at(14), {
      ...empty,
      login,
      missing: { ...LOADED, login: false },
    }),
    "a refused login and nothing ahead": inputAt(TUESDAY, at(14), {
      ...empty,
      login: {
        ...login,
        refused: true,
        text: "Die Uni hat deinen Uni-Login abgelehnt.",
        button: "Neu verbinden",
        later: null,
      },
    }),
    "before the first data": inputAt(TUESDAY, at(14), {
      ...empty,
      missing: { dates: true, central: true, timetable: true, ilias: true, login: true },
    }),
    "loaded, but nothing ahead": inputAt(TUESDAY, at(14), empty),
    "a programme without a plan": inputAt(TUESDAY, at(11), {
      ...busy,
      study: otherProgramme(registrationStudy([], [SHEET])),
    }),
  };
  return Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name, dayOf(input)]));
}
