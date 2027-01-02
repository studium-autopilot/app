import { describe, expect, it } from "vitest";
import { STATE_EXAMS, UNIVERSITY_EXAMS, nextUniversityExam } from "../exams/juraExamDates";
import type { StudyProfile } from "../profile";
import { attemptLimits } from "./freeAttempt";

const TODAY = "2027-01-02";
const limits = (studyStart: string, leaveSemesters: string[] = [], today = TODAY) => {
  const result = attemptLimits({ studyStart, leaveSemesters, track: "open" } as StudyProfile, today);
  if (!result) throw new Error("no limits");
  const name = (limit: { season: string; year: number }) => `${limit.season} ${limit.year}`;
  return {
    ...result,
    free: name(result.freeAttempt),
    better: name(result.improvement),
    freeLater: result.withoutLeave && name(result.withoutLeave.freeAttempt),
  };
};

describe("until when a Freiversuch counts", () => {
  it("is the exam at the end of the 8th semester, as the Landesjustizprüfungsamt's own example counts", () => {
    // "Studienbeginn im Wintersemester 2017/18: Freiversuch spätestens im Herbst 2021", said without the pandemic's semesters,
    // which are three of these eight: with them the count ends three semesters later.
    expect(limits("WS 2017/18").free).toBe("spring 2023");
    expect(limits("WS 2024/25")).toMatchObject({ free: "autumn 2028", better: "autumn 2029" });
    expect(limits("SS 2024")).toMatchObject({ free: "spring 2028", better: "spring 2029" });
  });

  it("leaves out the pandemic's semesters, and WS 2021/22 only for those who began in or right before it", () => {
    expect(limits("WS 2019/20").free).toBe("spring 2025");
    expect(limits("WS 2020/21").free).toBe("spring 2026");
    expect(limits("WS 2021/22").free).toBe("spring 2026");
    expect(limits("SS 2022").free).toBe("spring 2026");
  });

  it("counts leave, and says where the limit would lie if it didn't", () => {
    const seventh = limits("WS 2023/24", ["SS 2025"]);
    expect(seventh).toMatchObject({ free: "autumn 2027", freeLater: "spring 2028", leave: ["SS 2025"] });
    expect(seventh.freeAttempt).toMatchObject({ applyBy: "2027-04-30", open: true });
    expect(limits("WS 2023/24").withoutLeave).toBeNull();
    // Two in a row, and one the first semester can't be.
    expect(limits("WS 2023/24", ["WS 2023/24", "SS 2026", "WS 2025/26"])).toMatchObject({
      leave: ["WS 2025/26", "SS 2026"],
      freeLater: "autumn 2028",
    });
  });

  it("is open until the printed Meldefrist, and without one until the papers' month", () => {
    expect(limits("WS 2023/24", [], "2027-04-30").freeAttempt.open).toBe(true);
    expect(limits("WS 2023/24", [], "2027-05-01").freeAttempt.open).toBe(false);
    expect(limits("SS 2023").freeAttempt).toMatchObject({ season: "spring", year: 2027, open: false });
    expect(limits("WS 2024/25").freeAttempt).toMatchObject({ applyBy: null, open: true });
  });

  it("gives none before the study start is entered", () => {
    expect(attemptLimits({ studyStart: null, leaveSemesters: [], track: "open" }, TODAY)).toBeNull();
  });
});

describe("the printed days of law's exams", () => {
  it("run in order within each campaign", () => {
    for (const exam of STATE_EXAMS) {
      expect([exam.applyBy, ...exam.written, exam.oralFrom]).toEqual(
        [exam.applyBy, ...exam.written, exam.oralFrom].sort(),
      );
    }
    for (const exam of UNIVERSITY_EXAMS) {
      const days = [exam.applyBy, exam.paperBy, exam.written, ...exam.oral];
      expect(days).toEqual([...days].sort());
    }
  });

  it("offer the next campaign one can still register for, and none once they are used up", () => {
    expect(nextUniversityExam("2026-12-15")?.season).toBe("spring");
    expect(nextUniversityExam("2026-12-16")?.applyBy).toBe("2027-06-30");
    expect(nextUniversityExam("2027-07-01")).toBeNull();
  });
});
