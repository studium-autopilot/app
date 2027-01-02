import { bundledCatalog, publishedCalendar, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examsModel } from "./datesModel";

describe("the latest semester of a retake on Prüfungen", () => {
  it("is the following one for the Orientierungsprüfung's exam, the one after for the rest (B.Sc. Sportwissenschaft 2018)", () => {
    const failed = ["B110", "B180"];
    const study = {
      catalog: bundledCatalog("bsc-sportwissenschaft-sportmanagement-po2018"),
      profile: { track: "standard", studyStart: "WS 2025/26", leaveSemesters: [] },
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
    expect([...examsModel(study, "2027-02-20").retakeBy]).toEqual([
      ["B110", "SS 2027"],
      ["B180", "WS 2027/28"],
    ]);
  });
});
