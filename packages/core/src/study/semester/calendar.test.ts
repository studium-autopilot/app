import { describe, expect, it } from "vitest";
import { calendar } from "../testFixtures";
import { examPeriodsFor, parseSemesterCalendar, publishedCalendar, semesterDates, type ExamPeriod } from "./calendar";
import { easterSunday, estimateSemester, holidays } from "./estimate";
import { nextSemester, semesterBounds } from "./semesterName";

const published = publishedCalendar();

describe("semester calendar and estimates", () => {
  it("covers published semesters without gaps, keeps published overrides, and rejects out-of-order dates", () => {
    const names = published.semesters.map((s) => s.name);
    names.slice(1).forEach((name, i) => expect(name).toBe(nextSemester(names[i] as string)));
    for (const s of published.semesters) expect({ start: s.start, end: s.end }).toEqual(semesterBounds(s.name));
    expect(semesterDates(published, "WS 2022/23")).toMatchObject({ lectureStart: "2022-10-17", estimated: false });
    const bad = {
      source: "x",
      checkedOn: "2026-11-08",
      semesters: [{ ...published.semesters[0], lectureStart: "2016-10-01" }],
    };
    expect(parseSemesterCalendar(bad)).toEqual({ kind: "invalid", issues: ["SS 2016: dates out of order"] });
  });

  it("matches published 2026–2029 lecture periods/breaks and shifts summer start off Easter Monday", () => {
    for (const s of published.semesters.filter((x) => x.start >= "2026-10-01")) {
      const est = estimateSemester(s.name);
      expect([est.lectureStart, est.lectureEnd], s.name).toEqual([s.lectureStart, s.lectureEnd]);
      expect(
        est.breaks.map((b) => [b.kind, b.start, b.end]),
        s.name,
      ).toEqual(s.breaks.map((b) => [b.kind, b.start, b.end]));
    }
    expect(easterSunday(2031)).toBe("2031-04-13");
    expect(estimateSemester("SS 2031")).toMatchObject({ lectureStart: "2031-04-15", lectureEnd: "2031-07-26" });
    expect(semesterDates(calendar, "WS 2029/30").estimated).toBe(true);
    expect(holidays(2027).some((h) => h.kind === "ascension" && h.date === "2027-05-06")).toBe(true);
  });

  it("merges overlapping exam periods for a composed degree into one period per (semester, sitting)", () => {
    const periods: readonly ExamPeriod[] = [
      { semester: "WS 2026/27", sitting: "main", start: "2027-02-01", end: "2027-02-14", estimated: false },
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-02-10",
        end: "2027-02-22",
        estimated: true,
        department: "soziologie",
      },
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-02-05",
        end: "2027-02-28",
        estimated: false,
        department: "informatik",
      },
      {
        semester: "WS 2026/27",
        sitting: "resit",
        start: "2027-03-22",
        end: "2027-04-02",
        estimated: false,
        department: "wiwi",
      },
    ];
    expect(examPeriodsFor(periods, new Set(["soziologie", "wiwi"]))).toEqual([
      { semester: "WS 2026/27", sitting: "main", start: "2027-02-01", end: "2027-02-22", estimated: true },
      {
        semester: "WS 2026/27",
        sitting: "resit",
        start: "2027-03-22",
        end: "2027-04-02",
        estimated: false,
        department: "wiwi",
      },
    ]);
  });

  it("keeps disjoint exam periods separate while merging touching or overlapping ones", () => {
    const periods: readonly ExamPeriod[] = [
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-03-01",
        end: "2027-03-07",
        estimated: true,
        department: "soziologie",
      },
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-02-08",
        end: "2027-02-12",
        estimated: false,
        department: "informatik",
      },
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-02-01",
        end: "2027-02-07",
        estimated: false,
        department: "wiwi",
      },
    ];
    expect(examPeriodsFor(periods, new Set(["wiwi", "informatik", "soziologie"]))).toEqual([
      { semester: "WS 2026/27", sitting: "main", start: "2027-02-01", end: "2027-02-12", estimated: false },
      {
        semester: "WS 2026/27",
        sitting: "main",
        start: "2027-03-01",
        end: "2027-03-07",
        estimated: true,
        department: "soziologie",
      },
    ]);
  });
});
