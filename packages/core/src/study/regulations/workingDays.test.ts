import { describe, expect, it } from "vitest";
import { isWorkingDay, publicHolidays, workingDaysFrom } from "./workingDays";

describe("working days", () => {
  it("knows Baden-Württemberg's twelve statutory holidays, Easter-bound ones included", () => {
    const days = [...publicHolidays(2027)].sort();
    expect(days).toEqual([
      "2027-01-01",
      "2027-01-06",
      "2027-03-26",
      "2027-03-29",
      "2027-05-01",
      "2027-05-06",
      "2027-05-17",
      "2027-05-27",
      "2027-10-03",
      "2027-11-01",
      "2027-12-25",
      "2027-12-26",
    ]);
  });

  it("skips Sundays and holidays, and Saturdays unless the ordinance counts them", () => {
    expect(isWorkingDay("2027-01-29", false)).toBe(true);
    expect(isWorkingDay("2027-01-30", false)).toBe(false);
    expect(isWorkingDay("2027-01-30", true)).toBe(true);
    expect(isWorkingDay("2027-01-31", true)).toBe(false);
    expect(isWorkingDay("2027-01-06", true)).toBe(false);
    expect(isWorkingDay("2027-12-24", false)).toBe(true);
  });

  it("counts back from a Monday exam to the Friday, and across a holiday", () => {
    expect(workingDaysFrom("2027-02-01", 1, false)).toBe("2027-01-29");
    expect(workingDaysFrom("2027-02-01", 1, true)).toBe("2027-01-30");
    // Six working days before Friday 2 April 2027: Easter Monday (29 March) and Good Friday (26 March) don't count.
    expect(workingDaysFrom("2027-04-02", 6, false)).toBe("2027-03-23");
  });

  it("counts forward for a negative number, the day itself excluded", () => {
    // Exam on Thursday 4 February 2027: three working days after it end on Tuesday 9 February.
    expect(workingDaysFrom("2027-02-04", -3, false)).toBe("2027-02-09");
    expect(workingDaysFrom("2027-12-23", -2, false)).toBe("2027-12-27");
  });
});
