import { bundledCatalog, publishedCalendar, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examsModel } from "./datesModel";

describe("the latest semester of a retake on Prüfungen", () => {
  const retakeBy = (studyStart: string) => {
    const failed = ["B110", "B180"];
    const study = {
      catalog: bundledCatalog("bsc-sportwissenschaft-sportmanagement-po2018"),
      profile: { track: "standard", studyStart, leaveSemesters: [] },
      calendar: {
        ...publishedCalendar(),
        examPeriods: [
          { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
        ],
      },
      modules: failed.map((code) => ({ code, status: "failed", plannedSemester: "WS 2026/27" })),
      events: failed.map(
        (code) =>
          ({
            id: `central:${code}`,
            source: "central",
            title: `Klausur ${code}`,
            category: "exam",
            start: "2027-02-01",
            moduleCode: code,
            optional: false,
            estimated: false,
            resit: false,
            interimTest: false,
            cancelled: false,
          }) as StudyEvent,
      ),
      eventStates: [],
    } as unknown as StudyData;
    return [...examsModel(study, "2027-02-20").retakeBy];
  };

  it("is the following one for the Orientierungsprüfung's exam, the one after for the rest (B.Sc. Sportwissenschaft 2018)", () => {
    expect(retakeBy("WS 2026/27")).toEqual([
      ["B110", "SS 2027"],
      ["B180", "WS 2027/28"],
    ]);
  });

  it("is this semester's for the Orientierungsprüfung's exam in the 3rd study semester, the last it may be passed in", () => {
    expect(retakeBy("WS 2025/26")).toEqual([
      ["B110", "WS 2026/27"],
      ["B180", "WS 2027/28"],
    ]);
  });
});
