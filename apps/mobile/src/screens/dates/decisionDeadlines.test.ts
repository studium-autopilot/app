import {
  allExams,
  bundledCatalog,
  examOverview,
  moduleProcedureOf,
  publishedCalendar,
  type Exam,
  type ModuleState,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { decisionDeadlines } from "./decisionDeadlines";
import { withdrawDay } from "./withdrawal";

const calendar = {
  ...publishedCalendar(),
  examPeriods: [
    { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
    { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true },
  ],
};
const BASE = {
  source: "central",
  optional: false,
  estimated: false,
  resit: false,
  interimTest: false,
  cancelled: false,
} as const;
const exam = (code: string, start: string): StudyEvent =>
  ({
    ...BASE,
    id: `central:${code}`,
    title: `Klausur ${code}`,
    category: "exam",
    start,
    moduleCode: code,
  }) as StudyEvent;
const window = (id: string, from: string, until: string, patch: Partial<StudyEvent> = {}): StudyEvent =>
  ({
    ...BASE,
    id,
    title: "Prüfungsanmeldung",
    category: "deadline",
    start: from,
    end: until,
    registration: { kind: "exam", from, until },
    ...patch,
  }) as StudyEvent;

const deadlines = (modules: ModuleState[], today: string, without: string | null = null) => {
  const data = {
    catalog: bundledCatalog(),
    profile: { studyStart: "WS 2026/27", track: "open", leaveSemesters: [] },
    calendar,
    modules,
    events: [
      window("central:ht", "2026-12-07", "2027-01-18"),
      window("central:nt", "2027-03-08", "2027-03-15", { resit: true }),
      exam("B180", "2027-01-30"),
      exam("S100", "2027-02-08"),
    ],
    eventStates: [],
  } as unknown as StudyData;
  // `without`: a module whose part's general part dates no Nachteilsausgleich (a degree made of parts).
  const procedureOf = (e: Exam) => {
    const procedure = moduleProcedureOf(data.catalog, e.moduleCode);
    return procedure && e.moduleCode === without ? { ...procedure, disadvantage: null } : procedure;
  };
  const registered = (e: Exam) => e.moduleStatus === "registered";
  return decisionDeadlines({
    overview: examOverview(data, today),
    exams: allExams(data, today),
    procedureOf,
    today,
    registered,
    withdrawBy: (e) => withdrawDay(procedureOf(e), data.catalog, e, registered(e), today),
  }).map((d) => `${d.date} ${d.kind}${"exam" in d && d.exam ? ` ${d.exam.moduleCode}` : ""}`);
};

describe("decisionDeadlines", () => {
  it("puts the windows' last days, each registered exam's last day to withdraw and the Nachteilsausgleich in date order", () => {
    expect(
      deadlines(
        [
          { code: "B180", status: "running" },
          { code: "S100", status: "registered" },
        ],
        "2026-12-10",
      ),
    ).toEqual([
      "2027-01-02 disadvantage B180",
      "2027-01-18 registration",
      "2027-02-05 withdrawal S100",
      "2027-03-15 registration",
    ]);
  });

  it("drops what has passed: the Nachteilsausgleich goes to the next exam it is still ahead for", () => {
    expect(
      deadlines(
        [
          { code: "B180", status: "running" },
          { code: "S100", status: "registered" },
        ],
        "2027-01-05",
      ),
    ).toEqual([
      "2027-01-11 disadvantage S100",
      "2027-01-18 registration",
      "2027-02-05 withdrawal S100",
      "2027-03-15 registration",
    ]);
  });

  it("dates the Nachteilsausgleich by each exam's own general part: one whose part dates none gets none", () => {
    expect(
      deadlines(
        [
          { code: "B180", status: "running" },
          { code: "S100", status: "registered" },
        ],
        "2026-12-10",
        "B180",
      ),
    ).toEqual([
      "2027-01-11 disadvantage S100",
      "2027-01-18 registration",
      "2027-02-05 withdrawal S100",
      "2027-03-15 registration",
    ]);
  });

  it("picks the earliest Nachteilsausgleich application deadline even when it belongs to a later exam", () => {
    const data = {
      catalog: bundledCatalog(),
      profile: { studyStart: "WS 2026/27", track: "open", leaveSemesters: [] },
      calendar,
      modules: [
        { code: "B180", status: "running" },
        { code: "S100", status: "running" },
      ],
      events: [exam("B180", "2027-02-05"), exam("S100", "2027-02-12")],
      eventStates: [],
    } as unknown as StudyData;
    const base = moduleProcedureOf(data.catalog, "B180")!;
    // B180 (earlier exam, 4 weeks -> 2027-01-08) vs S100 (later exam, 6 weeks -> 2027-01-01): S100's application is due first.
    const procedureOf = (e: Exam) => ({
      ...base,
      disadvantage: { weeksBefore: e.moduleCode === "S100" ? 6 : 4, sources: [] },
    });
    const out = decisionDeadlines({
      overview: examOverview(data, "2026-12-10"),
      exams: allExams(data, "2026-12-10"),
      procedureOf,
      today: "2026-12-10",
      registered: () => false,
      withdrawBy: () => null,
    });
    expect(out).toMatchObject([{ kind: "disadvantage", date: "2027-01-01", exam: { moduleCode: "S100" }, weeks: 6 }]);
  });

  it("dates a law student's application four weeks before the Staatsprüfung, one before the faculty's exams", () => {
    const law = bundledCatalog("stex-rechtswissenschaft-po2019");
    const row = (code: string, today = "2026-12-10", days = ["2027-03-03", "2027-03-04"]) => {
      const data = {
        catalog: law,
        profile: { studyStart: "WS 2022/23", track: "winter", leaveSemesters: [] },
        calendar,
        modules: [{ code, status: "registered" }],
        events: days.map((day) => ({ ...exam(code, day), id: day, source: "own" })),
        eventStates: [],
      } as unknown as StudyData;
      return decisionDeadlines({
        overview: examOverview(data, today),
        exams: allExams(data, today),
        procedureOf: (e) => moduleProcedureOf(law, e.moduleCode),
        today,
        registered: () => true,
        withdrawBy: () => null,
      });
    };
    expect(row("StP")).toMatchObject([{ kind: "disadvantage", date: "2027-02-03", weeks: 4 }]);
    // Two papers, one application: the day after it is over, not due for the second paper.
    expect(row("StP", "2027-02-04")).toEqual([]);
    expect(row("OP GL")).toMatchObject([{ kind: "disadvantage", date: "2027-02-24", weeks: 1 }]);
    // The oral part comes three months after the papers, when they are long over; the next Staatsprüfung, in September, asks anew.
    const both = ["2027-03-03", "2027-03-04", "2027-06-21"];
    for (const today of ["2027-02-04", "2027-03-04", "2027-03-20"]) expect(row("StP", today, both)).toEqual([]);
    expect(row("StP", "2027-06-22", [...both, "2027-09-01", "2028-01-18"])).toMatchObject([{ date: "2027-08-04" }]);
    expect(row("StP", "2027-09-02", [...both, "2027-09-01", "2028-01-18"])).toEqual([]);
  });
});
