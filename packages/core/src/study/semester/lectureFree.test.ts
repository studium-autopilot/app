import { describe, expect, it } from "vitest";
import { calendar } from "../testFixtures";
import { lectureFreeDays } from "./lectureFree";
import { teachingDays } from "./teachingDays";

// Philip, 22.11.: "Termine Bildschirm soll klausuren und semesterferien eindeutig darstellen." The central data has no entry for
// the time between two lecture periods, so Termine takes it from the semester calendar.
describe("lectureFreeDays", () => {
  const free = lectureFreeDays(calendar);

  it("frees the time between two lecture periods, a break and a day off, and nothing in the lectures", () => {
    expect(free("2027-02-06")).toBeNull();
    expect(free("2027-02-07")).toEqual({ estimated: false });
    expect(free("2027-03-15")).toEqual({ estimated: false });
    expect(free("2027-04-11")).toEqual({ estimated: false });
    expect(free("2027-04-12")).toBeNull();
    expect(free("2026-08-10")).toEqual({ estimated: false });
    expect(free("2026-12-28")).toMatchObject({ estimated: false, break: { kind: "christmas", name: "Weihnachtspause" } });
    expect(free("2027-05-06")).toMatchObject({ estimated: false, dayOff: { kind: "ascension", name: "Christi Himmelfahrt" } });
    // Allerheiligen falls on a Sunday in 2026, which is no lecture day then either.
    expect(free("2026-11-01")).toMatchObject({ estimated: false, dayOff: { kind: "allSaints", name: "Allerheiligen" } });
    // A weekend in the lectures is a teaching day: block courses meet then.
    expect(free("2026-11-21")).toBeNull();
  });

  it("says where only the estimate of an unpublished semester frees a day, and which break it estimates", () => {
    // WS 2029/30 is not published: its Christmas break is estimated and has a kind, no name (the app names it, V1-2 22.11.).
    const christmas = free("2029-12-27");
    expect(christmas).toMatchObject({ estimated: true, break: { kind: "christmas", estimated: true } });
    expect(christmas?.break?.name).toBeUndefined();
    expect(free("2030-03-01")).toEqual({ estimated: true });
  });

  it("is lecture-free exactly where it is no teaching day", () => {
    const teaching = teachingDays(calendar);
    for (const day of ["2026-10-31", "2026-11-01", "2026-12-23", "2027-02-07", "2027-04-12", "2029-12-27", "2030-05-09"]) {
      expect(free(day) === null, day).toBe(teaching(day));
    }
  });
});
