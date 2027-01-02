import { berlinToUtc } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { averageGrade, distance, freeGrade, instant, listed, shortDate } from "./format";

const TODAY = "2026-11-09";

describe("format academic & Berlin-time invariants", () => {
  it("cuts grade averages instead of rounding (BRPO 2021 § 19 Abs. 3 Satz 3)", () => {
    expect(averageGrade(53 / 30)).toBe("1,76");
    expect(averageGrade(1.999)).toBe("1,99");
    expect(averageGrade(1.76, 1)).toBe("1,7");
    expect(averageGrade(2)).toBe("2,00");
    expect([freeGrade(1.85), freeGrade(2), freeGrade(1.1)]).toEqual(["1,85", "2,0", "1,1"]);
  });

  it("writes row dates without the year inside the study year and distances relative to today", () => {
    expect(shortDate("2026-10-19", TODAY)).toBe("Mo 19.10.");
    expect(shortDate("2027-09-30", TODAY)).toBe("Do 30.09.");
    expect(shortDate("2028-02-06", TODAY)).toBe("06.02.2028");
    expect(shortDate("2026-09-30", TODAY)).toBe("30.09.2026");
    expect([distance(TODAY, TODAY), distance("2026-11-10", TODAY), distance("2026-11-08", TODAY)]).toEqual([
      "heute",
      "morgen",
      "gestern",
    ]);
  });

  it("formats instants in Berlin wall time", () => {
    expect(instant(berlinToUtc(TODAY, 14 * 60 + 32), TODAY)).toBe("14:32");
    expect(instant(berlinToUtc("2026-11-08", 9 * 60), TODAY)).toBe("gestern, 09:00");
  });
});

describe("listed", () => {
  it('sets the last name off with "und", whatever the number', () => {
    expect([[], ["Deutsch"], ["Deutsch", "Spanisch"]].map(listed)).toEqual(["", "Deutsch", "Deutsch und Spanisch"]);
    expect(listed(["Deutsch", "Spanisch", "Portugiesisch"])).toBe("Deutsch, Spanisch und Portugiesisch");
  });
});
