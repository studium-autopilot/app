import { describe, expect, it } from "vitest";
import { calendar, profile } from "../testFixtures";
import { nthStudySemester, studySemesterNumber, studyTimeline } from "./studySemesters";

describe("study timeline and leave semesters", () => {
  it("numbers study semesters, skips leave semesters (never FS 1), and handles beforeStart / past regular length", () => {
    expect(studyTimeline(profile({ studyStart: null }), calendar, "2026-10-15", 6)).toMatchObject({
      studyStartAssumed: true,
      current: { studySemester: 1 },
    });
    const withLeave = profile({ studyStart: "WS 2025/26", leaveSemesters: ["SS 2026"] });
    const tl = studyTimeline(withLeave, calendar, "2026-10-15", 6);
    expect(tl.semesters.map((s) => `${s.semester.name}:${s.studySemester ?? "leave"}`)).toEqual([
      "WS 2025/26:1",
      "SS 2026:leave",
      "WS 2026/27:2",
      "SS 2027:3",
      "WS 2027/28:4",
      "SS 2028:5",
      "WS 2028/29:6",
    ]);
    expect(
      studyTimeline(profile({ leaveSemesters: ["WS 2026/27"] }), calendar, "2026-10-15", 6).current.studySemester,
    ).toBe(1);
    expect(studyTimeline(profile(), calendar, "2026-09-15", 6)).toMatchObject({
      beforeStart: true,
      current: { studySemester: 1 },
    });
    expect(studyTimeline(profile({ studyStart: "WS 2021/22" }), calendar, "2026-11-09", 6).current.studySemester).toBe(
      11,
    );
  });

  it("counts a study of more than ten years up to today", () => {
    const long = profile({ studyStart: "WS 2003/04", leaveSemesters: ["SS 2010"] });
    const { semesters, current } = studyTimeline(long, calendar, "2026-11-09", 12);
    expect([semesters.length, current.semester.name, current.studySemester]).toEqual([47, "WS 2026/27", 46]);
    expect(studySemesterNumber(long, "2026-11-09", "WS 2026/27")).toBe(46);
    expect(nthStudySemester(long, calendar, "2026-11-09", 46).name).toBe("WS 2026/27");
  });

  it("computes nthStudySemester and studySemesterNumber across leave semesters", () => {
    expect(nthStudySemester(profile({ leaveSemesters: ["SS 2027"] }), calendar, "2026-10-15", 4).end).toBe(
      "2029-03-31",
    );
    const p = profile({ studyStart: "WS 2025/26", leaveSemesters: ["SS 2026"] });
    expect([
      studySemesterNumber(p, "2026-10-15", "SS 2026"),
      studySemesterNumber(p, "2026-10-15", "WS 2026/27"),
      studySemesterNumber(p, "2026-10-15", "SS 2025"),
    ]).toEqual([1, 2, null]);
  });
});
