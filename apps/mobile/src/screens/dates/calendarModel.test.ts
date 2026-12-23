import type { StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { eventWhen } from "../model/events";
import { calendarDates } from "./calendarDates";
import {
  chipLabel,
  eventsAfter,
  eventsBefore,
  eventsOn,
  monthEntries,
  openWindows,
  whenBesideDay,
} from "./calendarModel";
import { examWindow, GENERAL, REENROLMENT, registrationStudy } from "./testing/registrationStudy";

const SEMESTER = "2026-10-01";
const TODAY = "2027-01-14";
const open = () => false;
const titles = (events: readonly StudyEvent[]) => events.map((event) => event.title);

describe("Termine lists every window open today", () => {
  const events = [REENROLMENT, GENERAL];

  it("under Läuft by its closing day, from the day after its opening to the day before it closes, and in one list only", () => {
    expect(eventsOn(events, TODAY)).toEqual([]);
    expect(titles(openWindows(events, TODAY, TODAY, open, SEMESTER))).toEqual([GENERAL.title]);
    expect(whenBesideDay(GENERAL, TODAY, true)).toBe("läuft · bis Mo 18.01.");
    expect(titles(openWindows(events, "2027-01-20", "2027-01-20", open, SEMESTER))).toEqual([REENROLMENT.title]);
    // The closing day's own list holds it, today's or a tapped one.
    expect(titles(eventsOn(events, "2027-01-18"))).toEqual([GENERAL.title]);
    expect(openWindows([GENERAL], "2027-01-18", "2027-01-18", open, SEMESTER)).toEqual([]);
    expect(openWindows([GENERAL], TODAY, "2027-01-18", open, SEMESTER)).toEqual([]);
    expect(openWindows([GENERAL], "2027-01-19", "2027-01-19", open, SEMESTER)).toEqual([]);
    expect(titles(eventsBefore(events, "2027-01-19", SEMESTER))).toEqual([GENERAL.title]);
  });

  it("a coming window stays under Später", () => {
    expect(titles(eventsAfter(events, TODAY))).toEqual([REENROLMENT.title]);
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

  it("the month marks the closing day beside the opening day", () => {
    const study = registrationStudy([], [GENERAL]);
    expect(monthEntries([GENERAL], study).map((entry) => entry.first)).toEqual(["2026-12-07", "2027-01-18"]);
  });

  it("a narrow cell names a course's registration by its module, last, where the line can break before the code", () => {
    const course = { ...GENERAL, title: "Anmeldung: Tutorial on Global Strategy", moduleCode: "B290" };
    expect(chipLabel(course)).toBe("B290 Anmeldung: Tutorial on Global Strategy");
    expect(chipLabel(course, true)).toBe("Anmeldung B290");
    expect(chipLabel(GENERAL, true)).toBe(GENERAL.title);
    // Without its time, which took the name's place where the two don't fit together.
    const timed = { ...course, endMinute: 720 };
    expect(monthEntries([timed], registrationStudy([], [])).map((entry) => entry.minute)).toEqual([
      undefined,
      undefined,
    ]);
  });
});
