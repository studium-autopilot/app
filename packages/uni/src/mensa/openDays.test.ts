import { describe, expect, it } from "vitest";
import { canteenOf } from "./canteens";
import { closedForNow, nextOpenDay, opensOn, type OpeningNow } from "./openDays";

const mensa = canteenOf("wilhelmstrasse")!;
const cafeteria = canteenOf("cafeteria-wilhelmstrasse")!;
const prinzKarl = canteenOf("prinz-karl")!;
const christmas: OpeningNow = { closed: false, closures: [{ start: "2026-12-23", end: "2027-01-06" }] };

describe("the days a canteen opens on", () => {
  it("counts both ends of a closure as closed (the feed listed a salad buffet for 4 and 5 January 2027)", () => {
    const days = ["2026-12-22", "2026-12-23", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"];
    expect(days.filter((day) => opensOn(mensa, christmas, day))).toEqual(["2026-12-22", "2027-01-07"]);
  });

  it("knows each canteen's weekdays, with and without the overview", () => {
    for (const opening of [undefined, christmas]) {
      expect(opensOn(mensa, opening, "2026-11-21")).toBe(false);
      expect(opensOn(cafeteria, opening, "2026-11-21")).toBe(true);
      expect(opensOn(cafeteria, opening, "2026-11-22")).toBe(false);
    }
  });

  it("finds the next open day past a closure and a weekend, and none where it knows no hours", () => {
    expect(nextOpenDay(mensa, christmas, "2026-12-22")?.date).toBe("2027-01-07");
    expect(nextOpenDay(mensa, undefined, "2026-11-20")?.date).toBe("2026-11-23");
    expect(nextOpenDay(cafeteria, undefined, "2026-11-20")).toMatchObject({
      date: "2026-11-21",
      slot: { end: 15 * 60 },
    });
    expect(nextOpenDay(prinzKarl, undefined, "2026-11-20")).toBeUndefined();
  });

  it("lets the overview overrule what the app brings about a canteen closed for now", () => {
    expect(closedForNow(prinzKarl, undefined)).toBe(true);
    expect(closedForNow(prinzKarl, { closed: false, closures: [] })).toBe(false);
    expect(opensOn(prinzKarl, { closed: false, closures: [] }, "2026-11-20")).toBe(true);
    expect(closedForNow(mensa, { closed: true, closures: [] })).toBe(true);
    expect(opensOn(mensa, { closed: true, closures: [] }, "2026-11-20")).toBe(false);
  });
});
