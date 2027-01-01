import { bundledCatalog, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { calendarDates } from "./calendarDates";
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
