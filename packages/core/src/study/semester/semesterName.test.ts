import { describe, expect, it } from "vitest";
import {
  compareSemesters,
  isSemesterName,
  nextSemester,
  parseSemesterName,
  semesterBounds,
  semesterOfDate,
} from "./semesterName";

describe("semester names", () => {
  it("follows the Baden-Württemberg periods (WS 1.10.–31.3., SS 1.4.–30.9.)", () => {
    expect(semesterOfDate("2026-10-15")).toBe("WS 2026/27");
    expect(semesterOfDate("2027-03-31")).toBe("WS 2026/27");
    expect(semesterOfDate("2027-04-01")).toBe("SS 2027");
    expect(semesterOfDate("2027-09-30")).toBe("SS 2027");
    expect(semesterOfDate("2027-01-10")).toBe("WS 2026/27");
    expect(semesterBounds("WS 2026/27")).toEqual({ start: "2026-10-01", end: "2027-03-31" });
    expect(semesterBounds("SS 2027")).toEqual({ start: "2027-04-01", end: "2027-09-30" });
  });

  it("steps forwards and backwards across the year change", () => {
    expect(nextSemester("WS 2026/27")).toBe("SS 2027");
    expect(nextSemester("SS 2027")).toBe("WS 2027/28");
    expect(nextSemester("WS 2026/27", 3)).toBe("SS 2028");
    expect(nextSemester("WS 2026/27", -1)).toBe("SS 2026");
    expect(nextSemester("WS 2099/00")).toBe("SS 2100");
    expect(compareSemesters("SS 2027", "WS 2026/27")).toBe(1);
  });

  it("parses only well-formed names", () => {
    expect(parseSemesterName("WS 2026/27")).toEqual({ term: "winter", year: 2026 });
    expect(parseSemesterName("SS 2027")).toEqual({ term: "summer", year: 2027 });
    expect(isSemesterName("WS 2026/28")).toBe(false);
    expect(isSemesterName("SoSe 2027")).toBe(false);
    expect(() => nextSemester("Sommer")).toThrow();
  });
});
