import { describe, expect, it } from "vitest";
import { weekCapacity } from "./capacity";
import { chooseShare, shareFromTargetGrade, targetDate } from "./target";
import { TIME_FACTOR, baseWeights, chapterWeights, relevanceLevel, timeLevel } from "./weights";

describe("weights", () => {
  it("weighs by pages (missing = mean), else by sub-chapters, else equally", () => {
    expect(baseWeights([{ pages: 40, partCount: 3 }, { pages: null, partCount: 9 }, { pages: 20, partCount: 0 }])).toEqual([40, 30, 20]);
    expect(baseWeights([{ pages: null, partCount: 9 }, { pages: null, partCount: 1 }, { pages: null, partCount: 0 }])).toEqual([9, 1, 5]);
    expect(baseWeights([{ pages: null, partCount: 0 }, { pages: null, partCount: 0 }])).toEqual([1, 1]);
    expect(chapterWeights([{ pages: 10, partCount: 0, level: "more" }, { pages: 10, partCount: 0, level: "less" }])).toEqual([15, 5]);
  });

  it("time per chapter: only when switched on, past exams from five on", () => {
    expect(relevanceLevel(null, null)).toBeNull();
    expect(relevanceLevel(4, 4)).toBeNull();
    expect(relevanceLevel(9, 12)).toBe("more");
    expect(relevanceLevel(3, 12)).toBe("less");
    expect(relevanceLevel(6, 12)).toBe("normal");
    const chapter = { inPastExams: 11 };
    expect(timeLevel(chapter, 12, true)).toBe("more");
    expect(timeLevel({ inPastExams: null }, 12, true)).toBe("normal");
    expect(timeLevel(chapter, 12, false)).toBe("normal");
    expect([TIME_FACTOR.less, TIME_FACTOR.normal, TIME_FACTOR.more]).toEqual([0.5, 1, 1.5]);
  });
});

describe("capacity", () => {
  const breaks = [{ from: "2026-12-23", to: "2027-01-06" }];
  it("counts Monday to Friday without breaks and days off; a week off counts 30 %", () => {
    expect(weekCapacity("2026-11-02", breaks, [])).toBe(1);
    expect(weekCapacity("2026-12-21", breaks, [])).toBe(0.4);
    expect(weekCapacity("2026-12-28", breaks, [])).toBe(0.3);
    expect(weekCapacity("2026-11-02", [], ["2026-11-02", "2026-11-03"])).toBe(0.6);
  });
  it("applies the student's factor, also in a break", () => {
    expect(weekCapacity("2026-11-02", [], [], 0.5)).toBe(0.5);
    expect(weekCapacity("2026-11-02", [], [], 0)).toBe(0);
    expect(weekCapacity("2026-12-28", breaks, [], 0.5)).toBeCloseTo(0.15);
  });
});

describe("target", () => {
  it("is the Sunday of the week after the share of the time, at most the Sunday before the exam week", () => {
    // Mon 12.10.2026 to Sat 6.2.2027 = 117 days; 70 % = 82 days → Sat 2.1.2027 → Sun 3.1.2027
    expect(targetDate("2026-10-12", "2027-02-06", 0.7)).toBe("2027-01-03");
    expect(targetDate("2026-10-12", "2027-02-06", 1)).toBe("2027-01-31");
    expect(targetDate("2026-10-12", "2027-02-06", 0.5)).toBe("2026-12-13");
  });
  it("takes the student's share (60, 70, 80) before the target grade, else 70 %", () => {
    expect([1.0, 1.5, 1.7, 2.5, 2.7, 4.0, null, 5].map(shareFromTargetGrade)).toEqual([0.6, 0.6, 0.7, 0.7, 0.8, 0.8, 0.7, 0.7]);
    expect(chooseShare(80, 1.3)).toEqual({ share: 0.8, source: "choice" });
    expect(chooseShare(null, 1.3)).toEqual({ share: 0.6, source: "targetGrade" });
    expect(chooseShare(65, 2.3)).toEqual({ share: 0.7, source: "targetGrade" });
    expect(chooseShare(null, null)).toEqual({ share: 0.7, source: "default" });
  });
});
