import { describe, expect, it } from "vitest";
import { calendar, profile } from "../testFixtures";
import { nthStudySemester, studySemesterNumber, studyTimeline } from "./studySemesters";

const names = (timeline: ReturnType<typeof studyTimeline>) =>
  timeline.semesters.map((s) => `${s.semester.name}:${s.studySemester ?? "leave"}`);

describe("study timeline", () => {
  it("without a study start, the semester of today is the first; six semesters, flagged as assumed", () => {
    const timeline = studyTimeline(profile({ studyStart: null }), calendar, "2026-10-15", 6);
    expect(timeline.semesters.map((s) => s.semester.name)).toEqual(["WS 2026/27", "SS 2027", "WS 2027/28", "SS 2028", "WS 2028/29", "SS 2029"]);
    expect(timeline.current.studySemester).toBe(1);
    expect(timeline.current.semester.lectureStart).toBe("2026-10-12");
    expect(timeline.studyStartAssumed).toBe(true);
  });

  it("from WS 2025/26 today is the 3rd study semester, with published dates for the past (bug #6)", () => {
    const timeline = studyTimeline(profile({ studyStart: "WS 2025/26" }), calendar, "2026-10-15", 6);
    expect(timeline.current).toMatchObject({ studySemester: 3, semester: { name: "WS 2026/27" } });
    expect(timeline.semesters[0]?.semester).toMatchObject({ lectureStart: "2025-10-13", estimated: false });
    expect(timeline.studyStartAssumed).toBe(false);
  });

  it("gives a leave semester no number and adds a semester at the end", () => {
    const timeline = studyTimeline(profile({ studyStart: "WS 2025/26", leaveSemesters: ["SS 2026"] }), calendar, "2026-10-15", 6);
    expect(names(timeline)).toEqual([
      "WS 2025/26:1", "SS 2026:leave", "WS 2026/27:2", "SS 2027:3", "WS 2027/28:4", "SS 2028:5", "WS 2028/29:6",
    ]);
    expect(timeline.current.studySemester).toBe(2);
  });

  it("ignores a leave entry for the first semester (no leave in FS 1)", () => {
    const timeline = studyTimeline(profile({ leaveSemesters: ["WS 2026/27"] }), calendar, "2026-10-15", 6);
    expect(timeline.current.studySemester).toBe(1);
  });

  it("runs on past the regular six semesters up to today", () => {
    const timeline = studyTimeline(profile({ studyStart: "WS 2021/22" }), calendar, "2026-11-09", 6);
    expect(timeline.current).toMatchObject({ studySemester: 11, semester: { name: "WS 2026/27" } });
    expect(timeline.semesters).toHaveLength(11);
  });

  it("before the study start the first semester is current", () => {
    const timeline = studyTimeline(profile(), calendar, "2026-09-15", 6);
    expect(timeline.beforeStart).toBe(true);
    expect(timeline.current.studySemester).toBe(1);
    expect(timeline.current.semester.name).toBe("WS 2026/27");
  });

  it("finds the n-th study semester beyond the list, skipping leave semesters", () => {
    expect(nthStudySemester(profile(), calendar, "2026-10-15", 4).end).toBe("2028-09-30");
    expect(nthStudySemester(profile({ studyStart: "SS 2027" }), calendar, "2026-10-15", 4).end).toBe("2029-03-31");
    expect(nthStudySemester(profile({ leaveSemesters: ["SS 2027"] }), calendar, "2026-10-15", 4).end).toBe("2029-03-31");
    expect(nthStudySemester(profile(), calendar, "2026-10-15", 9).name).toBe("WS 2030/31");
  });

  it("numbers a semester also past the timeline, a leave semester with the number before it", () => {
    const withLeave = profile({ studyStart: "WS 2025/26", leaveSemesters: ["SS 2026"] });
    expect(studySemesterNumber(withLeave, "2026-10-15", "WS 2025/26")).toBe(1);
    expect(studySemesterNumber(withLeave, "2026-10-15", "SS 2026")).toBe(1);
    expect(studySemesterNumber(withLeave, "2026-10-15", "WS 2026/27")).toBe(2);
    expect(studySemesterNumber(withLeave, "2026-10-15", "SS 2029")).toBe(7);
    expect(studySemesterNumber(withLeave, "2026-10-15", "SS 2025")).toBeNull();
  });
});
