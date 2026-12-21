import { describe, expect, it } from "vitest";
import { addDays, daysBetween, isIsoDate, isoWeek, mondayOf, parseIsoDate, toDayNumber, weekday } from "./isoDate";

describe("ISO dates", () => {
  it("parses only real calendar days", () => {
    expect(parseIsoDate("2028-02-29")).toEqual({ year: 2028, month: 2, day: 29 });
    for (const bad of ["2027-02-29", "2026-13-01", "2026-1-01", "2026-04-31", "26-11-09", ""])
      expect(parseIsoDate(bad), bad).toBeNull();
    expect(isIsoDate("2026-11-09")).toBe(true);
    expect(isIsoDate(20261109)).toBe(false);
  });

  it("reads the years 0000–0099 as themselves, not as 1900–1999", () => {
    expect(parseIsoDate("0000-02-29")).toEqual({ year: 0, month: 2, day: 29 });
    expect(addDays("0050-12-31", 1)).toBe("0051-01-01");
    expect(daysBetween("0099-12-31", "0100-01-01")).toBe(1);
  });

  it("throws on a malformed date instead of computing with it", () => {
    expect(() => toDayNumber("2026-02-30")).toThrow(/Not an ISO date/);
  });

  it("adds days across month, year and DST boundaries", () => {
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-11-09", "2027-01-01")).toBe(53);
    expect(daysBetween("2027-01-01", "2026-11-09")).toBe(-53);
  });

  it("knows weekdays and Mondays", () => {
    expect(weekday("2026-11-09")).toBe(1);
    expect(weekday("2026-11-15")).toBe(7);
    expect(mondayOf("2026-11-15")).toBe("2026-11-09");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  });

  it("numbers ISO weeks across year ends", () => {
    expect(isoWeek("2026-12-31")).toEqual({ year: 2026, week: 53 });
    expect(isoWeek("2027-01-01")).toEqual({ year: 2026, week: 53 });
    expect(isoWeek("2027-01-04")).toEqual({ year: 2027, week: 1 });
    expect(isoWeek("2024-12-30")).toEqual({ year: 2025, week: 1 });
  });
});
