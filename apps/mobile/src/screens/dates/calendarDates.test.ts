import type { StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { calendarDates, hiddenCount, isRequired } from "./calendarDates";
import { comingDates, eventsBefore, eventsOn, monthEntries, openWindows } from "./calendarModel";
import { examWindow, GENERAL, registrationStudy } from "./testing/registrationStudy";

const TODAY = "2026-11-16";
const SEMESTER = "2026-10-01";
const titles = (events: readonly StudyEvent[]) => events.map((event) => event.title);

const course = (id: string, from: string, until: string | undefined, patch: Partial<StudyEvent> = {}) =>
  examWindow(id, from, until, { registration: { kind: "course", from, ...(until ? { until } : {}) }, ...patch });
const talk: StudyEvent = {
  ...GENERAL,
  id: "central:angebote:vortrag",
  title: "Vortrag Versicherungen",
  category: "event",
  topic: "career",
  optional: true,
  start: "2026-11-26",
  end: "2026-11-26",
  startMinute: 1080,
  registration: { from: "2026-11-01", until: "2026-11-20", untilMinute: 720 },
};
const talkEntry = course("frist-vortrag", "2026-11-01", "2026-11-20", {
  title: "Anmeldefrist Vortrag Versicherungen",
  place: "Online-Formular",
  optional: true,
});
const past = course("vorbei", "2026-10-13", "2026-10-25", { title: "Tutorien-Anmeldung", place: "ILIAS-Kurs B110" });
const endless = course("ohne-ende", "2026-10-15", undefined, { title: "Tutorien-Anmeldung ohne Ende" });
const almaWindow = course("belegfrist", "2026-11-09", "2026-11-30", {
  title: "Übung zu Jahresabschluss",
  course: { semester: "WS 2026/27", kind: "exercise", group: "3" },
  enrollsIn: { semester: "WS 2026/27", title: "Übung zu Jahresabschluss" },
});

describe("Termine holds every registration of the former page Anmeldungen", () => {
  const study = registrationStudy([], [GENERAL, talk, talkEntry, past, endless], { courseWindows: [almaWindow] });
  const dates = calendarDates(study, TODAY);

  it("open ones under Läuft, coming ones under Später, closed ones under Vergangen, each once", () => {
    expect(titles(openWindows(dates, TODAY, TODAY, () => false, SEMESTER))).toEqual([
      "Anmeldung: Vortrag Versicherungen",
      "Anmeldung: Übung zu Jahresabschluss, Gruppe 3",
      "Tutorien-Anmeldung ohne Ende",
    ]);
    const running = new Set(openWindows(dates, TODAY, TODAY, () => false, SEMESTER));
    expect(titles(comingDates(dates, TODAY, running))).toEqual(["Vortrag Versicherungen", GENERAL.title]);
    expect(titles(eventsBefore(dates, TODAY, SEMESTER))).toEqual(["Tutorien-Anmeldung"]);
  });

  it("a talk stays on its own day, its registration on its closing day with where to register", () => {
    expect(titles(eventsOn(dates, "2026-11-26"))).toEqual(["Vortrag Versicherungen"]);
    const [closing] = eventsOn(dates, "2026-11-20");
    expect(closing?.window).toMatchObject({ place: "Online-Formular", untilMinute: 720 });
    const marks = monthEntries(dates, study, TODAY);
    expect(new Set(marks.map((entry) => entry.id)).size).toBe(marks.length);
  });

  it("one the student is in or has ticked stands below every open one, whenever it closes", () => {
    const settled = (date: StudyEvent) => date.title.includes("Vortrag");
    expect(titles(openWindows(dates, TODAY, TODAY, settled, SEMESTER)).at(-1)).toBe(
      "Anmeldung: Vortrag Versicherungen",
    );
  });

  it("one that closes today stands in the day's list alone", () => {
    const day = "2026-11-30";
    const then = calendarDates(study, day);
    expect(eventsOn(then, day).filter((date) => date.window?.closes === day)).toHaveLength(1);
    expect(titles(openWindows(then, day, day, () => false, SEMESTER))).toEqual(["Tutorien-Anmeldung ohne Ende"]);
  });

  it("of two that close on one day the earlier hour stands first, whichever opened first", () => {
    const at = (id: string, from: string, untilMinute: number) =>
      course(id, from, "2026-11-30", {
        title: `Belegfrist ${id}`,
        endMinute: untilMinute,
        registration: { kind: "course", from, until: "2026-11-30", untilMinute },
      });
    const two = calendarDates(
      registrationStudy([], [at("18 Uhr", "2026-11-01", 1080), at("9 Uhr", "2026-11-02", 540)]),
      TODAY,
    );
    expect(titles(openWindows(two, TODAY, TODAY, () => false, SEMESTER))).toEqual([
      "Belegfrist 9 Uhr",
      "Belegfrist 18 Uhr",
    ]);
  });

  it("one without an end asks nobody to sign up after its semester, nor counts as hidden", () => {
    const april = "2027-04-20";
    const later = calendarDates(registrationStudy([], [{ ...endless, topic: "career" }]), april);
    expect(openWindows(later, april, april, () => false, "2027-04-01")).toEqual([]);
    expect(hiddenCount(later, "2027-04-01")).toBe(0);
    expect(titles(openWindows(later, april, april, () => false, SEMESTER))).toEqual(["Tutorien-Anmeldung ohne Ende"]);
  });

  it("leaves out only the sign-up of an ILIAS group the student is in", () => {
    const own = course("gruppe", "2026-10-15", undefined, {
      source: "ilias",
      title: "Gruppe 2",
      category: "ilias",
      registration: { kind: "course", from: "2026-10-15", registered: true },
    });
    expect(calendarDates(registrationStudy([], [own]), TODAY)).toEqual([]);
  });
});

describe("the switch Pflicht", () => {
  const own: StudyEvent = { ...talk, id: "own:1", source: "own", title: "Lerngruppe" };
  delete own.registration;
  const required = { ...GENERAL, topic: "required" as const };
  const career = { ...past, topic: "career" as const };
  const breakTime: StudyEvent = { ...career, id: "central:pause", title: "Weihnachtspause", category: "lectureFree" };
  delete breakTime.registration;

  it("keeps what is mandatory, the student's own dates and the semester's phases, and counts what it hides", () => {
    const study = registrationStudy([], [required, own, talk, talkEntry, career, breakTime]);
    const dates = calendarDates(study, TODAY);
    expect(titles(dates.filter(isRequired)).sort()).toEqual(["Lerngruppe", GENERAL.title, "Weihnachtspause"].sort());
    // The talk, its open registration and the closed one of October.
    expect(hiddenCount(dates, SEMESTER)).toBe(3);
    expect(hiddenCount(dates, "2026-11-01")).toBe(2);
  });
});
