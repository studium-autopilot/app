import { publishedCalendar, weekday } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { dayOnPage, pageCount, pageOf, pageStart, scaleTitle, semesterMonths, semesterPlace } from "./calendarScale";

const TODAY = "2026-11-16";
const calendar = publishedCalendar();

describe("Termine's pages", () => {
  it("each zoom finds the page of a day again from the page's own first day", () => {
    for (const scale of ["week", "month", "semester"] as const)
      for (const day of ["2026-10-01", TODAY, "2026-12-31", "2027-01-01", "2027-03-31", "2027-04-01"]) {
        const page = pageOf(scale, day, TODAY);
        const start = pageStart(scale, page, TODAY);
        expect(start <= day).toBe(true);
        expect(pageOf(scale, start, TODAY)).toBe(page);
      }
  });

  it("starts a week on its Monday, a month on its first and a semester in October or April", () => {
    expect(pageStart("week", pageOf("week", "2026-11-22", TODAY), TODAY)).toBe(TODAY);
    expect(pageStart("month", pageOf("month", "2027-01-31", TODAY), TODAY)).toBe("2027-01-01");
    expect(pageStart("semester", pageOf("semester", "2027-05-05", TODAY), TODAY)).toBe("2027-04-01");
  });

  it("stays on the pages there are for a day out of reach", () => {
    expect(pageOf("month", "2001-01-01", TODAY)).toBe(0);
    expect(pageOf("month", "2050-01-01", TODAY)).toBe(pageCount("month") - 1);
  });

  it("chooses today on today's page, else the same weekday, the month's first or the first lecture day", () => {
    const on = (scale: "week" | "month" | "semester", day: string) =>
      dayOnPage(scale, pageOf(scale, day, TODAY), { selected: "2026-11-18", today: TODAY, calendar });
    expect(on("week", "2026-11-20")).toBe(TODAY);
    expect(on("week", "2026-11-23")).toBe("2026-11-25");
    expect(on("month", "2026-12-24")).toBe("2026-12-01");
    expect(weekday(on("semester", "2027-05-05"))).toBeLessThan(6);
    expect(on("semester", "2027-05-05") >= "2027-04-01").toBe(true);
  });

  it("a winter semester runs over the turn of the year", () => {
    expect(semesterMonths("WS 2026/27")).toEqual([
      "2026-10-01",
      "2026-11-01",
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
    ]);
    expect(semesterMonths("SS 2027")[0]).toBe("2027-04-01");
  });

  it("names another year only where it isn't today's", () => {
    expect(scaleTitle("month", TODAY, TODAY)).toBe("November");
    expect(scaleTitle("month", "2027-01-04", TODAY)).toBe("Januar 2027");
    expect(scaleTitle("semester", TODAY, TODAY)).toBe("WS 2026/27");
  });

  it("a weekend belongs to the lecture week it ends", () => {
    expect(semesterPlace(calendar, "2026-11-22")).toBe(semesterPlace(calendar, "2026-11-20"));
    expect(semesterPlace(calendar, "2026-11-23")).not.toBe(semesterPlace(calendar, "2026-11-22"));
  });
});
