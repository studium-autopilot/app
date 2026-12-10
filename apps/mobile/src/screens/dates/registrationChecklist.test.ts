import { bundledCatalog, examOverview, publishedCalendar, type ModuleState, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { EnrollmentCheck } from "../../state/connections";
import { registrationChecklist } from "./registrationChecklist";

const calendar = {
  ...publishedCalendar(),
  examPeriods: [
    { semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false },
    { semester: "WS 2026/27", sitting: "resit", start: "2027-03-30", end: "2027-04-10", estimated: true },
  ],
};

const BASE = { source: "central", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false } as const;
const exam = (code: string, start: string, patch: Partial<StudyEvent> = {}): StudyEvent =>
  ({ ...BASE, id: `central:${code}-${start}`, title: `Klausur ${code}`, category: "exam", start, moduleCode: code, ...patch }) as StudyEvent;
const window = (id: string, from: string, until: string, patch: Partial<StudyEvent> = {}): StudyEvent =>
  ({ ...BASE, id, title: "Prüfungsanmeldung", category: "deadline", start: from, end: until, registration: { kind: "exam", from, until }, ...patch }) as StudyEvent;
const MAIN = window("central:anmeldung-ht", "2026-12-07", "2027-01-18");
const RESIT = window("central:anmeldung-nt", "2027-03-08", "2027-03-15", { resit: true });

const study = (modules: ModuleState[], events: StudyEvent[]) =>
  ({
    catalog: bundledCatalog(),
    profile: { studyStart: "WS 2026/27", track: "open", leaveSemesters: [] },
    calendar,
    modules,
    events,
    eventStates: [],
  }) as unknown as StudyData;

const checklist = (modules: ModuleState[], events: StudyEvent[], today: string, enrollments: EnrollmentCheck | null = null) => {
  const data = study(modules, events);
  return registrationChecklist(data, examOverview(data, today), today, enrollments);
};
const rows = (list: ReturnType<typeof checklist>) => list?.items.map((item) => `${item.code}${item.exam ? ` ${item.exam.date}` : ""}${item.on ? " ✓" : ""}`);

describe("registrationChecklist", () => {
  it("lists the Haupttermin's exams and this semester's modules still without a date, ticked where registered", () => {
    const list = checklist(
      [{ code: "B180", status: "running" }, { code: "S100", status: "registered" }, { code: "E101", status: "running" }],
      [MAIN, RESIT, exam("B180", "2027-01-30"), exam("S100", "2027-02-08")],
      "2026-12-10",
    );
    expect(list?.entry.period.sitting).toBe("main");
    expect(list?.window.phase).toBe("open");
    expect(rows(list)).toContain("B180 2027-01-30");
    expect(rows(list)).toContain("S100 2027-02-08 ✓");
    expect(rows(list)).toContain("E101");
  });

  it("shows while the window is still to open, and not once it has closed and the Nachholtermin has nothing of the student's", () => {
    const events = [MAIN, RESIT, exam("B180", "2027-01-30")];
    expect(checklist([{ code: "B180", status: "running" }], events, "2026-12-05")?.window.phase).toBe("upcoming");
    expect(checklist([{ code: "B180", status: "running" }], events, "2027-01-20")).toBeNull();
  });

  it("gives the Nachholtermin a module failed in the Haupttermin, without a date there yet", () => {
    const list = checklist([{ code: "B180", status: "failed", attempt: 1 }], [MAIN, RESIT, exam("B180", "2027-01-30")], "2027-03-09");
    expect(list?.entry.period.sitting).toBe("resit");
    expect(rows(list)).toEqual(["B180"]);
    expect(list?.items[0]?.sitting).toBe("resit");
  });

  it("names an exam's own window where it isn't the period's", () => {
    const own = window("central:anmeldung-b321b", "2026-11-01", "2027-01-10", { moduleCode: "B321" });
    const list = checklist([{ code: "B321", status: "running" }], [MAIN, RESIT, own, exam("B321", "2027-02-01")], "2026-12-10");
    expect(list?.items.find((item) => item.code === "B321")?.ownWindow?.event.id).toBe(own.id);
  });

  it("ticks what Alma's page lists, by the exam's day or, still without a date, a day in the period, and says it is Alma's", () => {
    const entry = { moduleCode: "B180", status: "admitted", statusText: "zugelassen", semester: "WS 2026/27" } as const;
    const enrollments: EnrollmentCheck = {
      on: "2026-12-10",
      state: "entries",
      semester: "WS 2026/27",
      exams: [{ ...entry, title: "B180-1 Jahresabschluss", dates: ["2027-01-30"] }, { ...entry, title: "E101-1 VWL", moduleCode: "E101", dates: ["2027-02-03"] }],
      others: [],
    };
    const modules: ModuleState[] = [{ code: "B180", status: "running" }, { code: "S100", status: "registered" }, { code: "E101", status: "running" }, { code: "E210", status: "running" }];
    const list = checklist(modules, [MAIN, RESIT, exam("B180", "2027-01-30"), exam("S100", "2027-02-08")], "2026-12-10", enrollments);
    const byCode = new Map(list?.items.map((item) => [item.code, [item.on, item.alma?.kind ?? null]]));
    expect(byCode.get("B180")).toEqual([true, "registered"]);
    expect(byCode.get("S100")).toEqual([true, "absent"]);
    expect(byCode.get("E101")).toEqual([true, "registered"]);
    expect(byCode.get("E210")).toEqual([false, "absent"]);
  });
});
