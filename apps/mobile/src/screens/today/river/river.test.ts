import {
  bundledCatalog,
  publishedCalendar,
  semesterWeeks,
  weekPosition,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { flagsOf, rises } from "./flags";
import { NOT_LOADED } from "../emptyTiles";
import { frameFor } from "./frame";
import { datesOfWeek, riverOf } from "./riverModel";
import { allWritten, headOfWeek, headToday, portsAhead, portsOfWeek } from "./riverWords";

const calendar = {
  ...publishedCalendar(),
  examPeriods: [
    { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
    { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true },
  ],
} as StudyData["calendar"];
const semester = semesterWeeks(calendar, "WS 2026/27");
const LOADED = { dates: false, central: false, timetable: false, ilias: false, login: true };
const TO_FOLLOW = { value: "Termin folgt" };

const event = (start: IsoDate, title: string, more: Partial<StudyEvent>): StudyEvent => ({
  id: title,
  source: "central",
  category: "deadline",
  topic: "required",
  start,
  title,
  optional: false,
  estimated: false,
  resit: false,
  interimTest: false,
  cancelled: false,
  ...more,
});
const exam = (start: IsoDate, title: string, more: Partial<StudyEvent> = {}) =>
  event(start, title, { category: "exam", topic: undefined, ...more });

const EVENTS = [
  event("2026-12-16", "Übungsblatt 4", { startMinute: 720 }),
  event("2026-12-07", "Prüfungsanmeldung", { end: "2027-01-18" }),
  event("2026-12-18", "Freiwilliges Blatt", { optional: true }),
  exam("2027-01-30", "Klausur Jahresabschluss", { startMinute: 540 }),
  exam("2027-02-05", "Klausur Mikro II", { startMinute: 720, estimated: true }),
  exam("2026-12-17", "Zwischentest", { interimTest: true }),
];

function day(today: IsoDate, events: readonly StudyEvent[] = EVENTS) {
  const study: StudyData = {
    catalog: bundledCatalog(),
    calendar,
    profile: { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [] },
    modules: [],
    events,
    eventStates: [],
    courses: [],
  } as unknown as StudyData;
  const river = riverOf(study, semester, today);
  const position = weekPosition(calendar, today, "WS 2026/27");
  const ports = (more = {}) =>
    portsAhead({ river, semester, position, calendar, today, missing: LOADED, noExam: TO_FOLLOW, ...more });
  return { river, position, ports };
}

describe("riverOf", () => {
  it("flags the deadlines that matter, a window on its last day, and the real exams; written exams are lanterns", () => {
    const { river } = day("2026-12-14");
    expect(river.ahead.map((entry) => [entry.id, entry.date])).toEqual([
      ["Übungsblatt 4", "2026-12-16"],
      ["Prüfungsanmeldung", "2027-01-18"],
      ["Klausur Jahresabschluss", "2027-01-30"],
      ["Klausur Mikro II", "2027-02-05"],
    ]);
    expect(river.written).toEqual([]);
    expect(day("2027-02-01").river.written).toEqual(["2027-01-30"]);
  });

  it("has no week of the month after the semester", () => {
    const { river } = day("2026-12-14");
    const last = river.weeks[river.weeks.length - 1];
    expect(last?.month).toBe(3);
  });

  it("keeps every day on the picture", () => {
    const { river } = day("2026-12-14");
    for (const width of [343, 914]) {
      const frame = frameFor(width, river, 80);
      expect(frame.x(river.start)).toBeGreaterThan(0);
      expect(frame.x("2027-03-31")).toBeLessThan(width);
      expect(frame.x("2028-01-01")).toBeLessThan(width);
    }
  });
});

describe("frameFor", () => {
  it("makes the sky taller for more words and leaves the land under them as it is", () => {
    const { river } = day("2026-12-14");
    for (const width of [343, 914]) {
      const [short, long] = [frameFor(width, river, 80), frameFor(width, river, 240)];
      expect(long.base - short.base).toBe(160);
      expect(long.height - long.base).toBe(short.height - short.base);
    }
  });
});

describe("flags", () => {
  it("flies a flag low where its cloth would lie on the one before it", () => {
    const at = (...xs: number[]) =>
      rises(xs.map((x) => ({ x, cloth: 9 }))).map((rise) => (rise === 1 ? "high" : "low"));
    expect(at(0, 20, 40)).toEqual(["high", "high", "high"]);
    expect(at(0, 7, 13)).toEqual(["high", "low", "high"]);
    expect(at(0, 2, 4)).toEqual(["high", "low", "high"]);
  });

  it("stands every date that is still ahead in the water, none behind the boat", () => {
    const { river } = day("2026-12-14");
    const flags = flagsOf(river, frameFor(343, river, 80), "2026-12-21");
    expect(flags.map(({ id, next }) => [id, next])).toEqual([
      ["Prüfungsanmeldung", false],
      ["Klausur Jahresabschluss", false],
      ["Klausur Mikro II", false],
    ]);
  });
});

describe("the river's words", () => {
  it("names the week, the break, the exam period and the end of it", () => {
    const head = (today: IsoDate) => {
      const { river, position } = day(today);
      return headToday(river, position, today);
    };
    expect(head("2026-12-14")).toEqual({ title: "Woche 10 von 16", sub: "noch 54 Tage Vorlesungen" });
    expect(head("2026-12-28")).toMatchObject({ title: "Weihnachtspause" });
    expect(head("2027-02-08")).toMatchObject({ title: "Alles geschrieben", sub: "2 Prüfungen liegen hinter dir" });
  });

  it("celebrates only once nothing is left to write", () => {
    const later = [...EVENTS, exam("2027-02-12", "Klausur Makro II")];
    const { river, position } = day("2027-02-08", later);
    expect(allWritten(river, position)).toBe(false);
    expect(headToday(river, position, "2027-02-08")).toEqual({ title: "Prüfungsphase", sub: "noch 1 Prüfung" });
  });

  it("says the next deadline and the next exam, however many deadlines come before it", () => {
    const { ports } = day("2026-12-15");
    expect(ports().map(({ when, what, date, near }) => [when, what, date, near])).toEqual([
      ["morgen", "Übungsblatt 4", "Mi 16.12. · 12:00", true],
      ["in 46 Tagen", "Klausur Jahresabschluss", "Sa 30.01. · 09:00", false],
    ]);
  });

  it("says what isn't loaded, never that there is nothing", () => {
    const { ports } = day("2026-12-15", []);
    const missing = { ...LOADED, dates: true };
    expect(ports({ missing, noExam: { value: NOT_LOADED } }).map(({ when, what }) => [when, what])).toEqual([
      ["Noch nicht geladen", "Nächste Frist"],
      ["Noch nicht geladen", "Nächste Prüfung"],
    ]);
    expect(ports().map(({ when }) => when)).toEqual(["keine", "Termin folgt"]);
    expect(ports({ noExam: null })).toHaveLength(1);
    const unplanned = { value: "keine", sub: "Module unter Studium wählen" };
    expect(ports({ noExam: unplanned })[1]).toMatchObject({
      when: "keine",
      what: "Nächste Prüfung",
      date: unplanned.sub,
    });
  });

  it("points to the next semester after the last exam", () => {
    const { ports } = day("2027-02-16");
    expect(ports().map((port) => port.what)).toEqual(["Nächste Frist", "Neues Semester"]);
  });

  it("shows what a week holds, and counts what has no room", () => {
    const { river } = day("2026-12-14");
    const week = semester.weeks.find((entry) => entry.monday === "2027-01-25");
    if (!week) throw new Error("no such week");
    expect(headOfWeek(week, "2026-12-14")).toEqual({ title: "Woche 15", sub: "25.–31.01." });
    expect(portsOfWeek(datesOfWeek(river, week.monday), "2026-12-14", 2)).toMatchObject([
      { when: "Sa 30.01.", what: "Klausur Jahresabschluss", date: "in 47 Tagen · 09:00" },
    ]);
    expect(portsOfWeek([], "2026-12-14", 2)).toMatchObject([{ when: "Nichts fällig" }]);
    const crowded = portsOfWeek([...river.ahead], "2026-12-14", 2);
    expect(crowded.map((port) => port.when)).toEqual(["Mi 16.12.", "+ 3"]);
  });
});
