import { describe, expect, it } from "vitest";
import { alignToLectures, lectureBounds, reachedFlags } from "./lecture";
import { plan } from "./plan";
import { chapterFlags, moduleStatus } from "./status";

describe("lecture", () => {
  it("reached: with lecture dates only chapters the lecture covered by today; without any date all", () => {
    expect(reachedFlags(["2026-10-19", null, "2026-11-20"], "2026-11-10")).toEqual([true, false, false]);
    expect(reachedFlags([null, null], "2026-11-10")).toEqual([true, true]);
  });

  it("reached: once the lecture period is over, every chapter (Heute in the exam season, review o1)", () => {
    expect(reachedFlags(["2026-10-19", null], "2027-02-06", "2027-02-06")).toEqual([true, false]);
    expect(reachedFlags(["2026-10-19", null], "2027-02-08", "2027-02-06")).toEqual([true, true]);
  });

  it("without pre-learning: at the earliest a week after the lecture; the rest estimated from the lecture period", () => {
    expect(lectureBounds([{ weight: 1, lectureDate: "2026-10-19" }, { weight: 1, lectureDate: null }, { weight: 2, lectureDate: null }], "2026-10-12", "2026-11-30")).toEqual([
      { earliest: "2026-11-01", estimated: false },
      { earliest: "2026-11-08", estimated: true },
      { earliest: "2026-11-22", estimated: true },
    ]);
    const skipped = lectureBounds(
      [{ weight: 1, lectureDate: "2026-10-19" }, { weight: 1, lectureDate: null }, { weight: 1, lectureDate: "2026-11-02" }],
      "2026-10-12",
      "2026-11-30",
    );
    expect(skipped[1]).toEqual({ earliest: "2026-11-15", estimated: false });
    expect(lectureBounds([{ weight: 1, lectureDate: null }, { weight: 1, lectureDate: null }], "2026-10-12", "2026-11-09").map((b) => b.earliest)).toEqual([
      "2026-10-25",
      "2026-11-08",
    ]);
  });

  it("aligns: the later of plan and lecture, at most the Sunday before the exam week", () => {
    const bounds = [
      { earliest: "2026-11-01", estimated: false },
      { earliest: "2026-11-22", estimated: true },
      { earliest: "2027-02-14", estimated: true },
    ];
    expect(alignToLectures(["2026-11-08", "2026-11-15", "2026-11-29"], bounds, "2027-02-10")).toEqual({
      due: ["2026-11-08", "2026-11-22", "2027-02-07"],
      estimated: [false, true, false],
    });
  });
});

const four = (shares: number[], available = [true, true, true, true], reached = [true, true, true, true]) =>
  [0, 1, 2, 3].map((i) => ({ share: shares[i] ?? 0, available: available[i]!, reached: reached[i]! }));
const standAt = (today: string, chapters: ReturnType<typeof four>, preLearn = true) => {
  const p = plan({ chapters: chapters.map((c) => ({ weight: 1, share: c.share, deadline: null })), start: "2026-11-02", target: "2026-11-29", today, breaks: [], daysOff: [] });
  return moduleStatus({ chapters, due: p.due, today, target: "2026-11-29", exam: "2027-02-06", preLearn });
};

describe("moduleStatus", () => {
  it("on track, ahead, behind, waiting for a chapter that isn't there", () => {
    expect(standAt("2026-11-10", four([1]))).toMatchObject({ kind: "onTrack", thisWeek: [1] });
    expect(standAt("2026-11-10", four([1, 1, 1]))).toMatchObject({ kind: "ahead", count: 1 });
    expect(standAt("2026-11-17", four([]))).toMatchObject({ kind: "behind", count: 2, thisWeek: [0, 1, 2] });
    expect(standAt("2026-11-17", four([1], [true, false, false, false]))).toMatchObject({ kind: "waiting", count: 1 });
    expect(standAt("2026-11-17", four([], [true, false, false, false]))).toMatchObject({ kind: "behind", count: 1 });
    expect(standAt("2026-11-10", four([1, 0.5]))).toMatchObject({ kind: "onTrack", thisWeek: [1] });
  });

  it("everything understood, exam preparation after the target, exam past", () => {
    expect(standAt("2026-11-10", four([1, 1, 1, 1])).kind).toBe("done");
    expect(standAt("2026-12-01", four([1, 1, 1, 1]))).toMatchObject({ kind: "preparation", count: 0 });
    expect(standAt("2026-12-01", four([1, 1]))).toMatchObject({ kind: "preparation", count: 2, thisWeek: [2, 3] });
    expect(standAt("2027-02-07", four([1])).kind).toBe("examPast");
  });

  it("behind only with chapters the lecture covered; otherwise pre-learn, or waiting without pre-learning", () => {
    const notReached = [false, false, false, false];
    expect(standAt("2026-11-17", four([], undefined, [true, false, false, false]))).toMatchObject({ kind: "behind", count: 1 });
    expect(standAt("2026-11-17", four([], undefined, notReached))).toMatchObject({ kind: "preLearn", count: 2, thisWeek: [0, 1, 2] });
    expect(standAt("2026-11-17", four([], undefined, notReached), false)).toMatchObject({ kind: "waiting", count: 2 });
  });
});

describe("chapterFlags", () => {
  // Today Sun 1.11.2026, week from Mon 26.10.
  const flags = (chapter: Partial<{ available: boolean; reached: boolean; interimTestDate: string | null }>, due: string, preLearn = true, estimated = false) =>
    chapterFlags({
      chapters: [{ available: true, reached: true, interimTestDate: null, ...chapter }],
      due: [due],
      today: "2026-11-01",
      preLearn,
      estimated: [estimated],
    })[0]!;
  it("overdue only when available and covered; a past date without being overdue shows the reason instead", () => {
    expect(flags({}, "2026-10-25")).toMatchObject({ overdue: true, pastDue: false, lecture: null });
    expect(flags({ reached: false }, "2026-10-25")).toMatchObject({ overdue: false, pastDue: true, lecture: "before" });
    expect(flags({ reached: false }, "2026-10-25", false).lecture).toBe("after");
    expect(flags({ available: false }, "2026-10-25")).toMatchObject({ pastDue: true, notAvailable: true, lecture: null });
    expect(flags({ reached: false }, "2026-11-01")).toMatchObject({ pastDue: false, lecture: "before" });
    expect(flags({ reached: false }, "2026-11-08").lecture).toBeNull();
    expect(flags({}, "2026-11-08", true, true).estimated).toBe(true);
    expect(flags({ interimTestDate: "2026-11-13" }, "2026-11-08").interimTest).toBe("2026-11-13");
    expect(flags({ interimTestDate: "2026-10-30" }, "2026-11-08").interimTest).toBeNull();
  });
});
