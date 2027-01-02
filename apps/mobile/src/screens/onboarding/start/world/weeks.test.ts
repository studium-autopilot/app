import { addDays } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { EXAMS as calendar, road } from "./fixtures";
import { isThisWeek, roadBegins, standsBefore } from "./weeks";

const begins = (today: string) => roadBegins(calendar, today);

describe("the week at the student's feet", () => {
  it("is this one while there are lectures, and on a weekend the one that comes", () => {
    expect(begins("2026-11-11")).toBe("2026-11-09");
    expect(begins("2026-11-14")).toBe("2026-11-16");
    expect(begins("2026-12-22")).toBe("2026-12-21");
    // The first exams are written while the lectures still run.
    expect(begins("2027-02-02")).toBe("2027-02-01");
    expect(standsBefore(calendar, "2026-11-11")).toBe(2);
    expect(standsBefore(calendar, "2026-11-14")).toBe(0);
  });

  it("is the next one with lectures in a time without any", () => {
    // Between the years, over Whitsun, and between the semesters, where the next one counts from April or October on.
    expect(begins("2026-12-30")).toBe("2027-01-04");
    expect(begins("2027-05-19")).toBe("2027-05-24");
    for (const today of ["2027-02-10", "2027-02-17", "2027-03-31", "2027-04-07"])
      expect(begins(today)).toBe("2027-04-12");
    expect(begins("2026-10-07")).toBe("2026-10-12");
    expect(standsBefore(calendar, "2027-03-29")).toBe(2);
  });

  it("has days to lay something on, on every day of a year", () => {
    for (let i = 0; i < 365; i++) {
      const today = addDays("2026-10-01", i);
      const first = road({ calendar, today, timetable: null, sample: "said" }).weeks.find((week) => week.index === 0);
      expect([today, first?.days.length]).not.toEqual([today, 0]);
      expect([today, first?.boxes.length]).not.toEqual([today, 0]);
      const columns = first?.days.map((day) => day.column) ?? [];
      for (const flag of first?.flags ?? []) expect(columns).toContain(flag.column);
    }
  });

  it("is only Heute's while it is this one", () => {
    expect(isThisWeek(road(), "2026-11-11")).toBe(true);
    expect(isThisWeek(road({ today: "2027-03-10" }), "2027-03-10")).toBe(false);
  });
});
