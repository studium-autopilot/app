import { describe, expect, it } from "vitest";
import { berlinOffsetMinutes, berlinToUtc, clockOn, formatClock, parseClock, toBerlin } from "./berlin";
import { addDays, daysBetween, isoWeek, mondayOf, parseIsoDate, weekday } from "./isoDate";

const utc = (iso: string) => Date.parse(iso);

describe("isoDate", () => {
  it("does day arithmetic across DST and month ends", () => {
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
  it("rejects impossible dates", () => {
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("2026-13-01")).toBeNull();
  });
  it("knows weekdays, Mondays and ISO weeks", () => {
    expect(weekday("2026-11-09")).toBe(1);
    expect(weekday("2026-11-08")).toBe(7);
    expect(mondayOf("2026-11-08")).toBe("2026-11-02");
    expect(isoWeek("2027-01-01")).toEqual({ year: 2026, week: 53 });
    expect(isoWeek("2026-11-09")).toEqual({ year: 2026, week: 46 });
  });
});

describe("berlin", () => {
  it("sets a clock to another day at the real time of day, and lets it run on", () => {
    let real = utc("2026-11-12T10:30:15Z");
    const clock = clockOn("2027-02-08", { now: () => real });
    expect(toBerlin(clock.now())).toEqual({ date: "2027-02-08", minute: 690 });
    expect(clock.now() % 60_000).toBe(15_000);
    real += 90 * 60_000;
    expect(toBerlin(clock.now())).toEqual({ date: "2027-02-08", minute: 780 });
    // Into summer time: the wall clock stays the real one.
    expect(toBerlin(clockOn("2027-07-01", { now: () => utc("2026-11-12T10:30:00Z") }).now())).toEqual({
      date: "2027-07-01",
      minute: 690,
    });
  });
  it("switches offset at the EU rule", () => {
    expect(berlinOffsetMinutes(utc("2026-03-29T00:59:00Z"))).toBe(60);
    expect(berlinOffsetMinutes(utc("2026-03-29T01:00:00Z"))).toBe(120);
    expect(berlinOffsetMinutes(utc("2026-10-25T00:59:00Z"))).toBe(120);
    expect(berlinOffsetMinutes(utc("2026-10-25T01:00:00Z"))).toBe(60);
  });
  it("gives the Berlin day even when UTC is still on the day before", () => {
    expect(toBerlin(utc("2026-11-09T23:30:00Z"))).toEqual({ date: "2026-11-10", minute: 30 });
    expect(toBerlin(utc("2026-07-01T08:15:00Z"))).toEqual({ date: "2026-07-01", minute: 615 });
  });
  it("converts wall clock to instants, including the DST gaps", () => {
    expect(berlinToUtc("2026-12-01", 600)).toBe(utc("2026-12-01T09:00:00Z"));
    expect(berlinToUtc("2026-07-01", 600)).toBe(utc("2026-07-01T08:00:00Z"));
    expect(berlinToUtc("2026-03-29", 150)).toBe(utc("2026-03-29T01:30:00Z"));
    expect(berlinToUtc("2026-10-25", 150)).toBe(utc("2026-10-25T00:30:00Z"));
    expect(berlinToUtc("2026-10-25", 210)).toBe(utc("2026-10-25T02:30:00Z"));
  });
  it("parses and formats clock times", () => {
    expect(parseClock("9:15")).toBe(555);
    expect(parseClock("24:00")).toBe(1440);
    expect(parseClock("24:01")).toBeNull();
    expect(parseClock("12:60")).toBeNull();
    expect(formatClock(555)).toBe("09:15");
  });
});
