import { describe, expect, it } from "vitest";
import { addDays } from "../../time/isoDate";
import { calendar } from "../testFixtures";
import { parseSemesterCalendar, publishedCalendar, semesterDates } from "./calendar";
import { easterSunday, estimateSemester, holidays } from "./estimate";
import { nextSemester, semesterBounds } from "./semesterName";

const published = publishedCalendar();

describe("published calendar", () => {
  it("covers SS 2016 to SS 2029 without gaps, inside the semester periods", () => {
    const names = published.semesters.map((s) => s.name);
    expect(names[0]).toBe("SS 2016");
    expect(names[names.length - 1]).toBe("SS 2029");
    names.slice(1).forEach((name, i) => expect(name).toBe(nextSemester(names[i] as string)));
    for (const s of published.semesters) {
      expect({ start: s.start, end: s.end }).toEqual(semesterBounds(s.name));
      expect(s.estimated).toBe(false);
    }
  });

  it("matches the dates the plugin carried for 2026–2029", () => {
    const lectures = (name: string) => {
      const s = semesterDates(published, name);
      return [s.lectureStart, s.lectureEnd];
    };
    expect(lectures("WS 2026/27")).toEqual(["2026-10-12", "2027-02-06"]);
    expect(lectures("SS 2027")).toEqual(["2027-04-12", "2027-07-24"]);
    expect(lectures("WS 2028/29")).toEqual(["2028-10-16", "2029-02-10"]);
    expect(semesterDates(published, "WS 2026/27").breaks).toEqual([
      { kind: "christmas", name: "Weihnachtspause", start: "2026-12-23", end: "2027-01-06", estimated: false },
    ]);
  });

  it("uses the published start of older semesters, where the rule is wrong (bug #6: WS 2022/23 began 17.10.)", () => {
    expect(semesterDates(published, "WS 2022/23")).toMatchObject({ lectureStart: "2022-10-17", estimated: false });
    expect(estimateSemester("WS 2022/23").lectureStart).toBe("2022-10-10");
    expect(semesterDates(published, "WS 2020/21").lectureStart).toBe("2020-11-02");
  });

  it("rejects dates out of order", () => {
    const raw = { source: "x", checkedOn: "2026-11-08", semesters: [{ ...published.semesters[0], lectureStart: "2016-10-01" }] };
    expect(parseSemesterCalendar(raw)).toEqual({ kind: "invalid", issues: ["SS 2016: dates out of order"] });
    expect(parseSemesterCalendar({ semesters: [] }).kind).toBe("invalid");
  });
});

describe("estimates for unpublished semesters", () => {
  it("starts on the first Monday from 10.10./10.4. and ends on the Saturday of week 17/15", () => {
    expect(estimateSemester("WS 2035/36")).toMatchObject({ lectureStart: "2035-10-15", lectureEnd: "2036-02-09", estimated: true });
    expect(estimateSemester("SS 2035")).toMatchObject({ lectureStart: "2035-04-16", lectureEnd: "2035-07-28", estimated: true });
    // 14.4.2036 is Easter Monday: lectures start the day after, as in SS 2017 and SS 2022
    expect(estimateSemester("SS 2036")).toMatchObject({ lectureStart: "2036-04-15", lectureEnd: "2036-07-26" });
    expect(semesterDates(calendar, "WS 2029/30").estimated).toBe(true);
  });

  it("reproduces every published lecture period of 2026–2029", () => {
    for (const s of published.semesters.filter((x) => x.start >= "2026-04-01")) {
      const estimate = estimateSemester(s.name);
      expect([estimate.lectureStart, estimate.lectureEnd], s.name).toEqual([s.lectureStart, s.lectureEnd]);
    }
  });

  it("estimates breaks and days off like the published years", () => {
    for (const s of published.semesters.filter((x) => x.start >= "2026-10-01")) {
      const estimate = estimateSemester(s.name);
      expect(estimate.breaks.map((b) => [b.kind, b.start, b.end]), s.name).toEqual(s.breaks.map((b) => [b.kind, b.start, b.end]));
      expect(estimate.daysOff.map((d) => [d.kind, d.date]), s.name).toEqual(s.daysOff.map((d) => [d.kind, d.date]));
    }
    expect(estimateSemester("SS 2030").breaks[0]).toMatchObject({ start: "2030-06-10", end: "2030-06-15" });
  });

  it("moves a summer start off Easter Monday", () => {
    expect(easterSunday(2031)).toBe("2031-04-13");
    expect(estimateSemester("SS 2031").lectureStart).toBe("2031-04-15");
    expect(estimateSemester("SS 2031").lectureEnd).toBe("2031-07-26");
  });

  it("dates the holidays as the university lists them in every published semester", () => {
    for (const s of published.semesters) {
      for (const day of s.daysOff.filter((d) => d.kind !== "reformationDay")) {
        const year = Number(day.date.slice(0, 4));
        const holiday = holidays(year).find((h) => h.kind === day.kind);
        expect(holiday?.date, `${s.name} ${day.kind}`).toBe(day.date);
      }
    }
    expect(addDays(easterSunday(2029), 39)).toBe("2029-05-10");
  });
});
