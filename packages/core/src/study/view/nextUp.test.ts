import { describe, expect, it } from "vitest";
import { at, calendar, exam, series, session, studyData } from "../testFixtures";
import { nextUp, type NextItem } from "./nextUp";

const timetable = {
  series: [
    series("math", { moduleCode: "S100" }),
    series("micro", { moduleCode: "E210" }),
    series("law", { moduleCode: "B180" }),
    series("tut1", { moduleCode: "B180", kind: "tutorial", group: "1" }),
    series("tut2", { moduleCode: "B180", kind: "tutorial", group: "2" }),
  ],
  sessions: [
    session("math", "2026-11-16", "10:15", "11:45"),
    session("micro", "2026-11-16", "10:15", "12:45"),
    session("law", "2026-11-16", "14:15", "15:45"),
    session("law", "2026-11-17", "08:15", "09:45", { status: "cancelled", cancelledBy: "source" }),
    session("math", "2026-11-17", "12:15", "13:45"),
    session("micro", "2026-11-17", "16:15", "17:45", { status: "cancelled", cancelledBy: "source" }),
    session("tut1", "2026-11-18", "08:15", "09:45"),
    session("tut2", "2026-11-18", "08:15", "09:45"),
    session("math", "2026-11-18", "08:15", "09:45"),
    session("law", "2026-12-28", "08:15", "09:45", { status: "cancelled", cancelledBy: "break" }),
    session("law", "2027-01-07", "08:15", "09:45"),
  ],
};
const none = new Map<string, string>();
const name = (item: NextItem) => (item.kind === "exam" ? item.exam.event.title : item.series.id);
const said = (date: string, time: string, data = studyData({ calendar }), unsure = none) => {
  const next = nextUp(data, timetable, at(date, time), unsure);
  return (
    next && {
      date: next.date,
      running: next.running,
      lead: next.lead.map(name),
      cancelled: next.cancelled.map(name),
      rest: next.rest.map(name),
    }
  );
};

describe("nextUp", () => {
  it("leads with every class of the earliest start before the day, the rest of the day after it", () => {
    expect(said("2026-11-16", "07:30")).toEqual({
      date: "2026-11-16",
      running: false,
      lead: ["math", "micro"],
      cancelled: [],
      rest: ["law"],
    });
  });

  it("leads with the classes that run, each until its own end", () => {
    expect(said("2026-11-16", "10:30")).toMatchObject({ running: true, lead: ["math", "micro"], rest: ["law"] });
    expect(said("2026-11-16", "11:45")).toMatchObject({ running: true, lead: ["micro"], rest: ["law"] });
    expect(said("2026-11-16", "12:45")).toMatchObject({ running: false, lead: ["law"], rest: [] });
  });

  it("goes on to the next day with a class, and names what falls out before it", () => {
    expect(said("2026-11-16", "20:00")).toEqual({
      date: "2026-11-17",
      running: false,
      lead: ["math"],
      cancelled: ["law"],
      rest: ["micro"],
    });
  });

  it("keeps naming today's cancelled class when nothing else is on today", () => {
    expect(said("2026-11-17", "15:00")).toMatchObject({ date: "2026-11-18", cancelled: ["micro"] });
    expect(said("2026-11-17", "18:00")).toMatchObject({ date: "2026-11-18", cancelled: [] });
  });

  it("goes over a break to the first class after it, without its cancellations", () => {
    expect(said("2026-12-28", "07:00")).toEqual({
      date: "2027-01-07",
      running: false,
      lead: ["law"],
      cancelled: [],
      rest: [],
    });
  });

  it("counts the groups of a course whose group isn't known as one, after the student's own classes", () => {
    const unsure = new Map([
      ["tut1", "B180|tutorial"],
      ["tut2", "B180|tutorial"],
    ]);
    const next = nextUp(studyData({ calendar }), timetable, at("2026-11-18", "07:30"), unsure);
    expect(next?.lead.map((item) => [name(item), item.kind === "class" && item.groups])).toEqual([
      ["math", 0],
      ["tut1", 2],
    ]);
    const other = nextUp(studyData({ calendar }), timetable, at("2026-11-18", "07:30"), new Map([["math", "S100"]]));
    expect(other?.lead.map(name)).toEqual(["tut1", "tut2", "math"]);
  });

  it("puts an exam first on its day until it is over, also before an earlier class", () => {
    const data = studyData({
      calendar,
      events: [exam("2026-11-16", "S100", { startMinute: 12 * 60, endMinute: 13 * 60 + 30 })],
    });
    expect(said("2026-11-16", "08:00", data)).toMatchObject({
      lead: ["Klausur S100"],
      running: false,
      rest: ["math", "micro", "law"],
    });
    expect(said("2026-11-16", "13:00", data)).toMatchObject({ lead: ["Klausur S100"], running: true });
    expect(said("2026-11-16", "13:30", data)).toMatchObject({ lead: ["law"], rest: [] });
  });

  it("keeps an exam without a time first all day, never as running, and one without an end for two hours", () => {
    const day = studyData({ calendar, events: [exam("2026-11-16", "S100")] });
    expect(said("2026-11-16", "20:00", day)).toMatchObject({ lead: ["Klausur S100"], running: false });
    const open = studyData({ calendar, events: [exam("2026-11-16", "S100", { startMinute: 12 * 60 })] });
    expect(said("2026-11-16", "13:59", open)).toMatchObject({ lead: ["Klausur S100"] });
    expect(said("2026-11-16", "14:00", open)).toMatchObject({ lead: ["law"] });
  });

  it("puts an interim test among the classes by its time", () => {
    const data = studyData({
      calendar,
      events: [exam("2026-11-16", "S100", { startMinute: 17 * 60, endMinute: 18 * 60, interimTest: true })],
    });
    expect(said("2026-11-16", "07:30", data)).toMatchObject({
      lead: ["math", "micro"],
      rest: ["law", "Klausur S100"],
    });
  });

  it("leaves out the interim test of a passed module", () => {
    const data = studyData({
      calendar,
      modules: [{ code: "S100", status: "passed" }],
      events: [exam("2027-02-22", "S100", { startMinute: 17 * 60, interimTest: true })],
    });
    expect(said("2027-02-20", "10:00", data)).toBeNull();
    expect(said("2027-02-20", "10:00", { ...data, modules: [] })).toMatchObject({ lead: ["Klausur S100"] });
  });

  it("is null when nothing is ahead", () => {
    expect(said("2027-02-20", "10:00")).toBeNull();
  });
});
