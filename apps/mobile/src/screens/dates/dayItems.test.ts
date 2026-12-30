import { bundledCatalog, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { agendaAfter, agendaWeeks } from "./agendaWeeks";
import { calendarDates } from "./calendarDates";
import { comingDates } from "./calendarModel";
import { clockOn, countdown, lasting, moduleWord } from "./dateFacts";
import { dayItems, daySpan } from "./dayItems";
import { examOn, examWindow, registrationStudy, running } from "./testing/registrationStudy";

const DAY = "2026-11-18";
const catalog = bundledCatalog();
const event = (id: string, patch: Partial<StudyEvent>) => ({ ...examOn("S100", DAY), id, ...patch }) as StudyEvent;
const sheet = event("sheet", { title: "Abgabe Blatt 4", category: "deadline", endMinute: undefined, startMinute: 720 });
const talk = event("talk", { title: "Vortrag", category: "event", startMinute: 1215, moduleCode: undefined });
const exam = event("exam", { startMinute: 600, endMinute: 690 });
const festival = event("festival", { title: "Festival", category: "event", start: "2026-11-16", end: "2026-11-19" });
const window = examWindow("window", "2026-11-09", "2026-11-30", { title: "Anmeldung" });
const all = calendarDates(registrationStudy([running("S100")], [sheet, talk, exam, festival, window]), DAY);
const on = (day: string, done: string[] = []) => dayItems(day, all, [], catalog, (date) => done.includes(date.id));
const named = (list: readonly { title: string }[]) => list.map((one) => one.title);

describe("a day of the calendar", () => {
  it("keeps what is due off the time axis and what has a time on it, in order", () => {
    const day = on(DAY);
    expect(day.timed.map((item) => [item.start, item.end])).toEqual([
      [600, 690],
      [1215, 1275],
    ]);
    expect(named(day.due)).toEqual(["Abgabe Blatt 4"]);
    expect(named(day.allDay)).toEqual(["Festival"]);
  });

  it("a registration stands on the day it closes, not on those between", () => {
    expect(named(on("2026-11-30").due)).toEqual([expect.stringContaining("Anmeldung")]);
    expect(on("2026-11-20").due).toEqual([]);
  });

  it("an event an earlier version saved until 24:30 ends with its day", () => {
    const late = event("late", { title: "Feier", category: "event", startMinute: 1380, endMinute: 1470 });
    const dates = calendarDates(registrationStudy([running("S100")], [late]), DAY);
    expect(dayItems(DAY, dates, [], catalog, () => false).timed.map((item) => item.end)).toEqual([1440]);
  });

  it("spans what takes place, not what is ticked off", () => {
    expect(daySpan(on(DAY))).toEqual({ start: 600, end: 1275 });
    expect(daySpan(on(DAY, ["talk"]))).toEqual({ start: 600, end: 690 });
    expect(daySpan(on("2026-11-21"))).toBeNull();
  });
});

describe("the agenda", () => {
  const date = (id: string) => {
    const found = all.find((one) => one.id === id);
    if (!found) throw new Error(id);
    return found;
  };

  it("groups by week and day and names the weeks near today", () => {
    const later = calendarDates(
      registrationStudy(
        [running("S100")],
        [sheet, talk, event("next", { start: "2026-11-25" }), event("far", { start: "2026-12-07" })],
      ),
      DAY,
    );
    const weeks = agendaWeeks(later, "2026-11-16", (one) => one.start);
    expect(weeks.map((week) => week.days.map((day) => [day.day, day.dates.length]))).toEqual([
      [[DAY, 2]],
      [["2026-11-25", 1]],
      [["2026-12-07", 1]],
    ]);
    expect(weeks[0]?.label).toMatch(/^Diese Woche/);
    expect(weeks[1]?.label).toMatch(/^Nächste Woche/);
    expect(weeks[2]?.label).toMatch(/^07/);
  });

  it("holds the chosen day's own dates where no panel shows them, as in an iPad's week", () => {
    const three = ["a", "b", "c"].map((id) => event(id, { title: `Abgabe ${id}`, category: "deadline" }));
    const dates = calendarDates(registrationStudy([running("S100")], three), DAY);
    expect(comingDates(dates, agendaAfter(DAY, false), new Set())).toHaveLength(3);
    expect(comingDates(dates, agendaAfter(DAY, true), new Set())).toEqual([]);
  });

  it("counts the days while they are few", () => {
    expect(countdown(DAY, DAY)).toBeNull();
    expect(countdown("2026-11-19", DAY)).toBe("morgen");
    expect(countdown("2027-02-08", DAY)).toBeNull();
  });

  it("says a deadline's time, a talk's start and how long the rest lasts", () => {
    expect(clockOn(date("sheet"), DAY)).toBe("12:00");
    expect(clockOn(date("talk"), DAY)).toBe("20:15");
    expect(clockOn({ ...date("sheet"), startMinute: 540, endMinute: 720 }, DAY)).toBe("12:00");
    expect(lasting(date("exam"), DAY, DAY)).toBe("bis 11:30");
    expect(lasting(date("festival"), DAY, DAY)).toContain("19.11.");
    // "Fr 14:00–19:00, Sa 09:00–17:00" said 14:00 on Saturday too.
    const workshop = { ...date("festival"), start: DAY, end: "2026-11-19", startMinute: 840 };
    expect(clockOn(workshop, DAY)).toBe("14:00");
    expect(clockOn(workshop, "2026-11-19")).toBeNull();
  });

  it("names the module only where the title doesn't", () => {
    expect(moduleWord(date("sheet"), catalog)).toBe("S100 Mathe");
    expect(moduleWord(date("talk"), catalog)).toBeNull();
    expect(moduleWord({ ...date("sheet"), title: "Zwischentest 2 S100 Mathe" }, catalog)).toBeNull();
  });
});
