import type { StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { eventWhen } from "../model/events";
import { calendarDates } from "./calendarDates";
import { chipLabel, comingDates, comingDay, eventsBefore, eventsOn, monthEntries, openWindows } from "./calendarModel";
import { examOn, examWindow, GENERAL, REENROLMENT, registrationStudy } from "./testing/registrationStudy";

const SEMESTER = "2026-10-01";
const TODAY = "2027-01-14";
const open = () => false;
const titles = (events: readonly StudyEvent[]) => events.map((event) => event.title);

describe("Termine lists every window open today", () => {
  const events = [REENROLMENT, GENERAL];

  it("under Läuft by its closing day, from the day after its opening to the day before it closes, and in one list only", () => {
    expect(eventsOn(events, TODAY)).toEqual([]);
    expect(titles(openWindows(events, TODAY, TODAY, open, SEMESTER))).toEqual([GENERAL.title]);
    expect(titles(openWindows(events, "2027-01-20", "2027-01-20", open, SEMESTER))).toEqual([REENROLMENT.title]);
    // The closing day's own list holds it, today's or a tapped one.
    expect(titles(eventsOn(events, "2027-01-18"))).toEqual([GENERAL.title]);
    expect(openWindows([GENERAL], "2027-01-18", "2027-01-18", open, SEMESTER)).toEqual([]);
    expect(openWindows([GENERAL], TODAY, "2027-01-18", open, SEMESTER)).toEqual([]);
    expect(openWindows([GENERAL], "2027-01-19", "2027-01-19", open, SEMESTER)).toEqual([]);
    expect(titles(eventsBefore(events, "2027-01-19", SEMESTER))).toEqual([GENERAL.title]);
  });

  it("a coming window stays under Später", () => {
    expect(titles(comingDates(events, TODAY, new Set([GENERAL])))).toEqual([REENROLMENT.title]);
  });

  it("without a day's panel holds one that opened yesterday, and lists a coming one under its closing day once it began", () => {
    const opened = examWindow("gestern", "2027-01-13", "2027-02-15", { title: "Anmeldung seit gestern" });
    // The panel of the 13th would show it; an iPad's week has none.
    expect(openWindows([opened], TODAY, "2027-01-13", open, SEMESTER)).toEqual([]);
    expect(titles(openWindows([opened], TODAY, null, open, SEMESTER))).toEqual([opened.title]);

    const three = ["a", "b", "c"].map((id) => examWindow(id, "2027-02-05", "2027-02-10", { title: `Frist ${id}` }));
    const coming = comingDates(three, "2027-02-09", new Set());
    expect(titles(coming)).toEqual(["Frist a", "Frist b", "Frist c"]);
    expect(coming.map((date) => comingDay(date, "2027-02-09"))).toEqual(["2027-02-10", "2027-02-10", "2027-02-10"]);
    expect(comingDates(three, "2027-02-10", new Set())).toEqual([]);
  });

  it("a phase the chosen day lies in is no date to come", () => {
    const phase = { ...GENERAL, category: "exam" as const, start: "2027-02-01", end: "2027-02-12" };
    expect(comingDates([phase], "2027-02-05", new Set())).toEqual([]);
    expect(comingDates([phase], "2027-01-20", new Set())).toEqual([phase]);
  });

  it("the next to close first, one without an end last, which says since when it runs", () => {
    const endless = examWindow("ohne-ende", "2026-11-02", undefined, { title: "Anmeldung ohne Ende" });
    const sooner = examWindow("eher", "2026-12-07", "2027-01-16", { title: "Eigene Frist" });
    expect(
      titles(
        openWindows(
          calendarDates(registrationStudy([], [endless, GENERAL, sooner]), TODAY),
          TODAY,
          TODAY,
          open,
          SEMESTER,
        ),
      ),
    ).toEqual(["Anmeldung: Eigene Frist", GENERAL.title, "Anmeldung ohne Ende"]);
    expect(eventWhen(endless, TODAY)).toBe("läuft · seit Mo 02.11.");
  });

  it("the month marks a window's closing day, and its opening day only until it is open", () => {
    const study = registrationStudy([], [GENERAL]);
    const marks = (today: string) => monthEntries([GENERAL], study, today).map(({ first, opens }) => [first, opens]);
    expect(marks("2026-12-01")).toEqual([
      ["2026-12-07", true],
      ["2027-01-18", undefined],
    ]);
    expect(marks(TODAY)).toEqual([["2027-01-18", undefined]]);
  });

  it("nor does the month keep the opening of a window without an end once it is open", () => {
    const endless = examWindow("ohne-ende", "2026-11-02", undefined, { title: "Anmeldung ohne Ende" });
    const marks = (today: string) =>
      monthEntries([endless], registrationStudy([], []), today).map(({ first, opens }) => [first, opens]);
    expect(marks("2026-11-02")).toEqual([["2026-11-02", true]]);
    expect(marks(TODAY)).toEqual([]);
    // A deadline is its own day, however long ago: it opens nothing.
    const deadline = { ...endless, registration: undefined } as StudyEvent;
    expect(monthEntries([deadline], registrationStudy([], []), TODAY)).toHaveLength(1);
  });

  it("a date nobody has published yet goes into the month as unsure", () => {
    const exam = examOn("B180", "2027-01-30");
    const unsure = (patch: Partial<StudyEvent>) =>
      monthEntries([{ ...exam, ...patch }], registrationStudy([], []), TODAY)[0]?.unsure;
    expect(unsure({})).toBeUndefined();
    expect(unsure({ estimated: true })).toBe(true);
    expect(unsure({ unofficial: true })).toBe(true);
  });

  it("one that opens and closes the same day is due when it closes", () => {
    const morning = { ...GENERAL, start: "2027-01-20", end: undefined, startMinute: 540, endMinute: 720 };
    const [mark, ...more] = monthEntries([morning as StudyEvent], registrationStudy([], []), TODAY);
    expect(mark?.minute).toBe(720);
    expect(more).toEqual([]);
  });

  it("a narrow cell names a course's registration by its module, last, where the line can break before the code", () => {
    const course = { ...GENERAL, title: "Anmeldung: Tutorial on Global Strategy", moduleCode: "B290" };
    expect(chipLabel(course)).toBe("B290 Anmeldung: Tutorial on Global Strategy");
    expect(chipLabel(course, true)).toBe("Anmeldung B290");
    expect(chipLabel(GENERAL, true)).toBe(GENERAL.title);
    const [mark] = monthEntries([course], registrationStudy([], []), TODAY);
    expect(mark).toMatchObject({ code: "B290", short: "Anmeldung B290" });
  });
});
