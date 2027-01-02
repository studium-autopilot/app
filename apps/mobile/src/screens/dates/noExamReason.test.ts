import { bundledCatalog, type ModuleState, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examsModel, noExamReason } from "./datesModel";
import { examOn, registrationStudy, running } from "./testing/registrationStudy";

const TODAY = "2027-02-20";
const reason = (study: StudyData) => noExamReason(examsModel(study, TODAY), study);
/** M.Sc. Informatik's model plan names no modules: only what the student chose is there. */
const catalog = bundledCatalog("msc-informatik-po2021");
const informatik = (modules: readonly ModuleState[], assessment = "Hausarbeit") =>
  registrationStudy(modules, [examOn("INFO-4311", "2027-02-10")], {
    catalog: { ...catalog, modules: catalog.modules.map((m) => ({ ...m, assessment })) },
    profile: {
      programme: catalog.id,
      track: Object.keys(catalog.rules)[0],
      studyStart: "WS 2026/27",
      leaveSemesters: [],
    },
  } as unknown as Partial<StudyData>);

describe("why Heute's tile and Prüfungen have no exam", () => {
  it("names what the student can do or expect: choose modules, wait for a date, or neither", () => {
    const paper = running("BIO-4260");
    expect(reason(informatik([]))).toBe("unplanned");
    expect(reason(informatik([paper]))).toBe("withoutDate");
    expect(reason(informatik([paper], "Klausur"))).toBe("toFollow");
    // The semester's one exam is written: with a Hausarbeit left no date follows, with nothing left the next semester's do.
    expect(reason(informatik([running("INFO-4311"), paper]))).toBe("withoutDate");
    expect(reason(informatik([running("INFO-4311")]))).toBe("toFollow");
  });

  it("still waits for a failed exam's retake where no exam periods name a Nachholtermin, but not after the last attempt", () => {
    const failed = (attempt: number): ModuleState => ({ code: "INFO-4311", status: "failed", attempt });
    const { calendar } = informatik([]);
    const study = (attempt: number) => ({
      ...informatik([failed(attempt), running("BIO-4260")]),
      calendar: { ...calendar, examPeriods: [] },
    });
    expect(reason(study(1))).toBe("toFollow");
    // The third attempt is open, though no rule dates its last semester.
    expect(reason(study(2))).toBe("toFollow");
    expect(reason(study(3))).toBe("withoutDate");
  });

  it("still waits for a failed exam's Nachholtermin beside a Hausarbeit", () => {
    const study = informatik([{ code: "INFO-4311", status: "failed", attempt: 1 }, running("BIO-4260")]);
    const [main] = study.calendar.examPeriods;
    const resit = { ...main!, sitting: "resit" as const, start: "2027-03-22", end: "2027-04-10" };
    expect(reason({ ...study, calendar: { ...study.calendar, examPeriods: [main!, resit] } })).toBe("toFollow");
  });
});
