import { describe, expect, it } from "vitest";
import { breakName, dayOffName } from "./calendarNames";

describe("names of the semester calendar's breaks and days off", () => {
  it("keeps the name the university publishes", () => {
    expect(breakName({ kind: "whitsun", name: "Pfingstferien", start: "2027-05-18", end: "2027-05-22", estimated: false })).toBe("Pfingstferien");
    expect(dayOffName({ kind: "reformationDay", name: "500 Jahre Reformationstag", date: "2017-10-31", estimated: false })).toBe("500 Jahre Reformationstag");
  });

  it("names an estimate by its kind: it has no name of its own", () => {
    expect(breakName({ kind: "christmas", start: "2029-12-23", end: "2030-01-06", estimated: true })).toBe("Weihnachtspause");
    expect(breakName({ kind: "whitsun", start: "2030-05-28", end: "2030-06-02", estimated: true })).toBe("Pfingstpause");
    expect(dayOffName({ kind: "ascension", date: "2030-05-30", estimated: true })).toBe("Christi Himmelfahrt");
    expect(dayOffName({ kind: "labourDay", date: "2030-05-01", estimated: true })).toBe("Tag der Arbeit");
  });

  it("leaves a kind without a name of its own unnamed", () => {
    expect(breakName({ kind: "other", start: "2030-01-07", end: "2030-01-08", estimated: true })).toBeNull();
    expect(dayOffName({ kind: "other", date: "2030-01-07", estimated: true })).toBeNull();
  });
});
