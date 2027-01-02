/** Which printed state-exam and PJ dates reach an invented student, and that none of them is ever a day too late. */
import { describe, expect, it } from "vitest";
import bundled from "../../../data/state-exam-dates.json";
import { isAllowedLink } from "../../central";
import { CAMPUS_LINK_DOMAINS } from "../../campus";
import { weekday, type IsoDate } from "../../time/isoDate";

import { profileInCatalog } from "../catalog/lookup";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { studyData } from "../testFixtures";
import { examOverview } from "../view/examOverview";
import { examFrom } from "./exams";
import { isRelevantEvent } from "./relevance";
import { remindsStudent, writesExam } from "./reminders";
import { oralExamWeeks, stateExamApplications, stateExamEvents } from "./stateExamDates";

const study = (programme: string, studyStart: string, modules: ModuleState[] = []) => {
  const catalog = bundledCatalog(programme);
  const profile = profileInCatalog(catalog, { programme, studyStart, track: "open", leaveSemesters: [] });
  return studyData({ catalog, profile, modules });
};
const medicine = (start: string, modules?: ModuleState[]) => study("stex-humanmedizin-po2016", start, modules);
const dentistry = (start: string, modules?: ModuleState[]) => study("stex-zahnmedizin-po2022", start, modules);
const days = (data: ReturnType<typeof study>, today: IsoDate, module: string) =>
  stateExamEvents(data, today)
    .filter((event) => event.moduleCode === module)
    .map((event) => `${event.start} ${event.title}`);

describe("state exam dates", () => {
  it("are the sitting of the semester the plan puts the exam in, with the application before it", () => {
    // Begun in the SS 2025, the fourth semester is the WS 2026/27.
    expect(days(medicine("SS 2025"), "2027-01-02", "HM-M1")).toEqual([
      "2027-01-10 Antrag auf Zulassung: M1",
      "2027-02-11 M1: letzter Tag für fehlende Nachweise",
      "2027-03-16 M1 schriftlich, 1. Tag",
      "2027-03-17 M1 schriftlich, 2. Tag",
      "2027-03-22 M1 mündlich-praktisch (Zeitraum)",
    ]);
  });

  it("ask for the next application until it is ticked or the student is registered, not for one years ahead", () => {
    const open = (modules: ModuleState[] = [], done: string[] = []) => {
      const data = medicine("SS 2025", modules);
      const eventStates = done.map((eventId) => ({ eventId, done: true, hidden: false, updatedAt: 0 }));
      const events = stateExamEvents(data, "2027-01-04");
      return stateExamApplications({ ...data, events, eventStates }, "2027-01-04");
    };
    expect(open().map((event) => `${event.start} ${event.title}`)).toEqual(["2027-01-10 Antrag auf Zulassung: M1"]);
    expect(open([], [open()[0]?.id ?? ""])).toEqual([]);
    expect(open([{ code: "HM-M1", status: "registered" }])).toEqual([]);
  });

  it("keep the M2's days once April has begun, though they lie in the next semester", () => {
    const registered: ModuleState[] = [{ code: "HM-M2", status: "registered" }];
    for (const modules of [[], registered])
      expect(days(medicine("SS 2022", modules), "2027-04-05", "HM-M2")).toContain("2027-04-13 M2 schriftlich, 1. Tag");
  });

  it("name the next sitting once the planned one is over, with its application", () => {
    const over = days(medicine("SS 2025"), "2027-05-03", "HM-M1");
    expect(over[0]).toBe("2027-06-10 Antrag auf Zulassung: M1");
    expect(over).toContain("2027-08-24 M1 schriftlich, 1. Tag");
    expect(over.join()).not.toContain("2027-03-16");
  });

  it("show a failed exam's next sitting without an application: the office summons to it", () => {
    const failed: ModuleState[] = [{ code: "HM-M1", status: "failed" }];
    const next = days(medicine("SS 2025", failed), "2027-05-03", "HM-M1");
    expect(next).toContain("2027-08-24 M1 schriftlich, 1. Tag");
    expect(next.join()).not.toContain("Antrag");
  });

  it("name the next sitting after an application or a failed attempt, not the later one the plan names", () => {
    const m1 = (status: ModuleState["status"], plannedSemester: string, attempt = 1): ModuleState[] => [
      { code: "HM-M1", status, plannedSemester, attempt },
    ];
    const at = (today: IsoDate, modules: ModuleState[]) => days(medicine("SS 2025", modules), today, "HM-M1");
    expect(at("2027-01-12", m1("registered", "SS 2027"))).toContain("2027-03-16 M1 schriftlich, 1. Tag");
    expect(at("2027-01-12", m1("registered", "SS 2027"))).toContain(
      "2027-02-11 M1: letzter Tag für fehlende Nachweise",
    );
    for (const state of [m1("failed", "WS 2027/28"), m1("planned", "WS 2027/28", 2)])
      expect(at("2027-05-03", state)).toContain("2027-08-24 M1 schriftlich, 1. Tag");
    // After the third attempt no sitting is the student's.
    expect(at("2027-05-03", m1("failed", "WS 2026/27", 3))).toEqual([]);
  });

  it("remind until the exam is passed", () => {
    const reminded = (modules: ModuleState[]) => {
      const data = { ...medicine("SS 2025", modules), eventStates: [] };
      const today = "2027-01-02";
      const own = stateExamEvents(data, today).filter((event) => event.moduleCode === "HM-M1");
      const events = { ...data, events: own };
      return own.map((e) =>
        e.category === "exam"
          ? writesExam(examFrom(e, events, today), events, today)
          : remindsStudent(e, events, today),
      );
    };
    expect(reminded([])).toEqual([true, true, true, true, true]);
    expect(new Set(reminded([{ code: "HM-M1", status: "passed" }]))).toEqual(new Set([false]));
  });

  it("list the weeks of an oral part until they are over or the exam is passed, and call none of them estimated", () => {
    const weeks = (today: IsoDate, modules?: ModuleState[]) => {
      const data = dentistry("WS 2022/23", [{ code: "ZM-Z1", status: "passed" }, ...(modules ?? [])]);
      const events = stateExamEvents(data, today);
      expect(events.some((event) => event.estimated)).toBe(false);
      return oralExamWeeks({ ...data, events }, today).map(
        (event) => `${event.start} ${event.end} ${event.moduleCode}`,
      );
    };
    const registered: ModuleState[] = [{ code: "ZM-Z2", status: "registered" }];
    expect(weeks("2027-01-04")).toEqual(["2027-02-22 2027-03-25 ZM-Z2"]);
    expect(weeks("2027-03-25", registered)).toHaveLength(1);
    expect(weeks("2027-03-26", registered)).toEqual([]);
    expect(weeks("2027-03-01", [{ code: "ZM-Z2", status: "passed" }])).toEqual([]);
  });

  it("show nothing where no office has printed a day yet", () => {
    expect(days(medicine("WS 2026/27"), "2027-01-02", "HM-M2")).toEqual(["2031-06-10 Antrag auf Zulassung: M2"]);
    expect(days(dentistry("SS 2025"), "2027-01-02", "ZM-Z1")).toEqual(["2027-01-10 Antrag auf Zulassung: Z1"]);
    expect(stateExamEvents(study("stex-rechtswissenschaft-po2019", "WS 2024/25"), "2027-01-02")).toEqual([]);
  });

  it("give the PJ of the student's own cohort, its bookings before it and no application", () => {
    // The eleventh semester from the SS 2022 is the SS 2027.
    const own = days(medicine("SS 2022"), "2027-01-02", "HM-PJ");
    expect(own).toContain("2027-05-17 PJ: 1. Tertial beginnt");
    expect(own.join()).not.toMatch(/Antrag|2026-11-16/);
  });

  it("reach the student as their own exams and deadlines, in Prüfungen and wherever dates are filtered", () => {
    const data = medicine("SS 2025");
    const events = stateExamEvents(data, "2027-01-02");
    for (const event of events) expect(isRelevantEvent(event, data, "2027-01-02"), event.id).toBe(true);
    const overview = examOverview({ ...data, events }, "2027-01-02");
    const listed = [...overview.periods.flatMap((p) => p.exams), ...overview.outsidePeriods].map((e) => e.event.title);
    expect(listed).toContain("M1 schriftlich, 1. Tag");
  });
});

describe("the bundled dates", () => {
  const rows = Object.entries(bundled.programmes).flatMap(([programme, exams]) =>
    exams.flatMap((exam) =>
      exam.sittings.flatMap((s) => s.events.map((row) => ({ programme, exam, sitting: s, row }))),
    ),
  );

  it("have a source that opens, a category and days in order", () => {
    for (const { row } of rows) {
      expect(isAllowedLink(row.url, CAMPUS_LINK_DOMAINS), row.url).toBe(true);
      expect(row.source).not.toBe("");
      expect(["deadline", "exam", "semester"]).toContain(row.category);
      const end = (row as { end?: string }).end;
      expect(end === undefined || end > row.start, row.id).toBe(true);
    }
    expect(new Set(rows.map(({ row }) => row.id)).size).toBe(rows.length);
  });

  it("belong to exams of their catalog", () => {
    for (const { programme, exam } of rows)
      expect(
        bundledCatalog(programme).modules.some((module) => module.code === exam.module),
        exam.module,
      ).toBe(true);
  });

  it("put every written exam on a weekday and every Tertial on a Monday", () => {
    for (const { row } of rows) {
      if (row.title.includes("schriftlich")) expect([1, 2, 3, 4, 5], row.id).toContain(weekday(row.start));
      if (row.title.includes("Tertial")) expect(weekday(row.start), row.id).toBe(1);
    }
  });
});
