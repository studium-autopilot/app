import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { deadline, eventState, exam, profile, state, studyData } from "../testFixtures";
import { examOverview } from "./examOverview";

describe("examOverview", () => {
  const data = studyData({
    profile: profile({ studyStart: "WS 2025/26" }),
    modules: [state("B110", { status: "passed", grade: 2.3 }), state("B180", { status: "running" })],
    events: [exam("2027-02-06", "B110"), exam("2027-01-30", "B180")],
  });

  it("shows the next two exam periods with their exams, modules still without a date and exams outside", () => {
    const overview = examOverview(
      studyData({
        modules: [{ code: "B180", status: "recognised" }],
        events: [
          exam("2027-02-08", "B110"),
          exam("2027-02-08", "B110", { title: "Zwischentest B110", interimTest: true }),
          exam("2027-02-01", "S100", { id: "central:s100" }),
          exam("2026-12-15", "S110"),
        ],
        eventStates: [{ eventId: "central:s100", done: true, hidden: false, updatedAt: 0 }],
      }),
      "2026-11-15",
    );
    expect(overview.periods.map((p) => p.period.sitting)).toEqual(["main", "resit"]);
    expect(overview.periods[0]?.exams.map((e) => `${e.moduleCode}${e.interimTest ? " zt" : ""}${e.done ? " done" : ""}`)).toEqual([
      "S100 done", "B110", "B110 zt",
    ]);
    expect(overview.dateToFollow).toEqual(["E101"]);
    expect(overview.outsidePeriods.map((e) => e.moduleCode)).toEqual(["S110"]);
  });

  it("lists an interim test outside the periods under Demnächst, as a real exam there (bug: it was left out)", () => {
    const overview = examOverview(
      studyData({ events: [exam("2026-11-13", "S100", { title: "Zwischentest 1 S100", interimTest: true }), exam("2026-12-15", "S110")] }),
      "2026-11-09",
    );
    expect(overview.outsidePeriods.map((e) => `${e.moduleCode}${e.interimTest ? " zt" : ""}`)).toEqual(["S100 zt", "S110"]);
    // An interim test is no exam date for the module: it still waits for one.
    expect(overview.dateToFollow).toContain("S100");
  });

  it("leaves out exams still ahead of a module the student has passed", () => {
    const overview = examOverview(data, "2026-11-09");
    expect(overview.periods.flatMap((p) => p.exams.map((e) => e.moduleCode))).toEqual(["B180"]);
  });

  it("leaves out a written exam of a module passed in an earlier semester: another cohort's (bug: \"bestanden\" with the old grade)", () => {
    const overview = examOverview(
      studyData({
        profile: profile({ studyStart: "WS 2025/26" }),
        modules: [
          state("B110", { status: "passed", grade: 2.3, plannedSemester: "WS 2025/26" }),
          state("B180", { status: "passed", grade: 1.7, plannedSemester: "WS 2026/27" }),
          state("E101", { status: "passed", grade: 1.7 }),
        ],
        events: [exam("2027-02-06", "B110"), exam("2027-01-30", "B180"), exam("2027-02-03", "E101")],
      }),
      "2027-02-08",
    );
    expect(overview.periods[0]?.exams.map((e) => e.moduleCode)).toEqual(["B180", "E101"]);
  });
});

describe("examOverview: registration windows and both sittings", () => {
  const main = deadline("2026-12-07", "Prüfungsanmeldung Haupttermin WS 2026/27", { registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
  const resit = deadline("2027-03-08", "Prüfungsanmeldung Nachholtermin WS 2026/27", {
    resit: true,
    registration: { kind: "exam", from: "2027-03-08", until: "2027-03-15" },
  });
  const old = deadline("2026-05-31", "Prüfungsanmeldung Haupttermin SS 2026", { registration: { kind: "exam", from: "2026-05-31", until: "2026-07-05" } });
  const course = deadline("2026-12-01", "Anmeldung Seminar", { registration: { kind: "course", from: "2026-12-01", until: "2026-12-10" } });

  it("gives each period the window of its sitting that closes before it, and the timeline the windows of the season", () => {
    const overview = examOverview(studyData({ events: [main, resit, old, course, exam("2027-02-06", "B110")] }), "2026-11-15");
    expect(overview.periods.map((p) => p.registration?.event.title)).toEqual([main.title, resit.title]);
    expect(overview.periods[0]?.registration?.phase).toBe("upcoming");
    // The summer's window closed before this month; a course registration is no exam window.
    expect(overview.windows.map((w) => w.event.title)).toEqual([main.title, resit.title]);
  });

  // Review 21.11.: these windows came without `closes`, which every new reader of a window's end reads.
  it("carries each window's closing day, as `registrations` does", () => {
    const overview = examOverview(studyData({ events: [main, resit, exam("2027-02-06", "B110")] }), "2026-11-15");
    expect(overview.windows.map((w) => w.closes)).toEqual(["2027-01-18", "2027-03-15"]);
  });

  it("registers an exam in its module's own window, else in its period's; interim tests in none", () => {
    const own = deadline("2026-11-20", "Anmeldung Klausur S110", { moduleCode: "S110", registration: { kind: "exam", until: "2026-12-01" } });
    const b110 = exam("2027-02-06", "B110");
    const s110 = exam("2026-12-15", "S110");
    const test = exam("2027-02-01", "S100", { interimTest: true, title: "Zwischentest S100" });
    const overview = examOverview(studyData({ events: [main, own, b110, s110, test] }), "2026-11-15");
    expect(overview.registrationOf[b110.id]?.event.title).toBe(main.title);
    expect(overview.registrationOf[s110.id]?.event.title).toBe(own.title);
    expect(overview.registrationOf[test.id]).toBeUndefined();
    expect(overview.registrationOf[s110.id]?.phase).toBe("open");
  });

  it("keeps a window that closed for the exams of its period, even after this month began", () => {
    const b110 = exam("2027-02-06", "B110");
    const overview = examOverview(studyData({ events: [main, b110] }), "2027-02-02");
    expect(overview.periods[0]?.registration?.phase).toBe("closed");
    expect(overview.registrationOf[b110.id]?.phase).toBe("closed");
    expect(overview.windows).toEqual([]);
  });

  it("shows the other sitting of the season's modules: the Nachholtermin of a Haupttermin exam, and the reverse", () => {
    const overview = examOverview(
      studyData({
        modules: [state("E101", { status: "registered", examSitting: "resit" }), state("B180", { status: "passed", grade: 1.7 })],
        events: [
          exam("2027-02-06", "B110"),
          exam("2027-04-01", "B110", { resit: true }),
          exam("2027-02-10", "E101"),
          exam("2027-04-07", "E101", { resit: true }),
          exam("2027-04-02", "B180", { resit: true }),
        ],
      }),
      "2026-11-15",
    );
    const [first, second] = overview.periods;
    expect(first?.exams.map((e) => e.moduleCode)).toEqual(["B110"]);
    expect(first?.otherSitting.map((e) => e.moduleCode)).toEqual(["E101"]);
    expect(second?.exams.map((e) => e.moduleCode)).toEqual(["E101"]);
    // B180 is passed: its resit is no second chance for this student.
    expect(second?.otherSitting.map((e) => e.moduleCode)).toEqual(["B110"]);
  });
});

describe("examOverview: windows a second look found", () => {
  it("never gives a module's Haupttermin window to its Nachholtermin exam", () => {
    const own = deadline("2026-12-07", "Anmeldung zur Klausur B110", { moduleCode: "B110", registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
    const resit = exam("2027-04-01", "B110", { resit: true });
    const overview = examOverview(
      studyData({ modules: [state("B110", { status: "registered", examSitting: "resit" })], events: [own, resit] }),
      "2027-01-10",
    );
    expect(overview.periods[1]?.exams.map((e) => e.event.id)).toEqual([resit.id]);
    expect(overview.registrationOf[resit.id]).toBeUndefined();
  });

  it("draws a window that a course repeats with the same days once", () => {
    const central = deadline("2026-12-07", "Prüfungsanmeldung Haupttermin WS 2026/27", { registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
    const course = deadline("2026-12-07", "Anmeldung zur Klausur B110", { moduleCode: "B110", registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
    expect(examOverview(studyData({ events: [central, course] }), "2026-11-15").windows.map((w) => w.event.title)).toEqual([central.title]);
  });
});

// P022: a module with two exams in one sitting (B321) gave the second the first one's window, and an exam outside the
// periods got none, even when its sitting's window closes before it.
describe("examOverview: each exam's own window", () => {
  const plan = (id: string) => `central:pruefungsplan-ws-2026-27-${id}`;
  const general = deadline("2026-12-07", "Prüfungsanmeldung Haupttermin WS 2026/27", { registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" } });
  const brand = exam("2026-12-14", "B321", { id: plan("b321b-ht"), title: "Prüfung B321 Brand Management" });
  const marketing = exam("2027-02-01", "B321", { id: plan("b321k-ht"), title: "Prüfung B321 International Marketing" });
  const brandWindow = deadline("2026-11-01", "Prüfungsanmeldung B321 Brand Management", {
    id: plan("b321b-ht-anmeldung"),
    moduleCode: "B321",
    registration: { kind: "exam", from: "2026-11-01", until: "2026-12-09" },
  });
  // P019: the data's workaround, the general window again as International Marketing's own entry.
  const marketingWindow = deadline("2026-12-07", "Prüfungsanmeldung B321 International Marketing", {
    id: plan("b321k-ht-anmeldung"),
    moduleCode: "B321",
    registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" },
  });
  const b321 = [state("B321", { status: "registered" })];
  const windowOf = (events: Parameters<typeof studyData>[0], id: string) => examOverview(studyData(events), "2026-12-06").registrationOf[id];

  it("gives each of a module's exams its own window: Brand Management its plan window, International Marketing the general one", () => {
    const events = { modules: b321, events: [general, brandWindow, brand, marketing] };
    expect(windowOf(events, brand.id)?.event.id).toBe(brandWindow.id);
    expect(windowOf(events, marketing.id)?.event.id).toBe(general.id);
  });

  it("still gives International Marketing the general window's days with P019's entry in the data", () => {
    const events = { modules: b321, events: [general, brandWindow, marketingWindow, brand, marketing] };
    expect(windowOf(events, brand.id)?.event.id).toBe(brandWindow.id);
    const window = windowOf(events, marketing.id);
    expect([window?.from, window?.until]).toEqual(["2026-12-07", "2027-01-18"]);
  });

  it("keeps a plan window with its exam when the student hid that exam", () => {
    const events = { modules: b321, events: [general, brandWindow, brand, marketing], eventStates: [eventState(brand.id, { hidden: true })] };
    expect(windowOf(events, marketing.id)?.event.id).toBe(general.id);
  });

  it("gives a plan window whose exam the data doesn't hold to its module's exam, as any module window", () => {
    const own = exam("2026-12-14", "B321", { id: "central:2026-12-14-klausur-b321" });
    expect(windowOf({ modules: b321, events: [general, brandWindow, own] }, own.id)?.event.id).toBe(brandWindow.id);
  });

  it("gives an exam outside the periods its sitting's general window when that closes before it (E323, E380)", () => {
    const e323 = exam("2027-01-21", "E323");
    const e380 = exam("2027-02-14", "E380");
    const events = { modules: [state("E323", { status: "registered" }), state("E380", { status: "registered" })], events: [general, e323, e380] };
    const overview = examOverview(studyData(events), "2026-12-06");
    expect(overview.outsidePeriods.map((e) => e.moduleCode)).toEqual(["E323", "E380"]);
    expect(overview.registrationOf[e323.id]?.event.id).toBe(general.id);
    expect(overview.registrationOf[e380.id]?.event.id).toBe(general.id);
  });

  it("does so for a Master's exams too (E463, DS407)", () => {
    const e463 = exam("2027-01-26", "E463");
    const ds407 = exam("2027-01-27", "DS407");
    const events = {
      catalog: bundledCatalog("msc-economics-po2023"),
      modules: [state("E463", { status: "registered" }), state("DS407", { status: "registered" })],
      events: [general, e463, ds407],
    };
    expect(windowOf(events, e463.id)?.event.id).toBe(general.id);
    expect(windowOf(events, ds407.id)?.event.id).toBe(general.id);
  });

  it("gives an exam outside the periods no window when its sitting's closes after it, nor the Nachholtermin's", () => {
    const early = exam("2027-01-15", "E323");
    const resitWindow = deadline("2027-03-08", "Prüfungsanmeldung Nachholtermin WS 2026/27", {
      resit: true,
      registration: { kind: "exam", from: "2027-03-08", until: "2027-03-15" },
    });
    const late = exam("2027-03-20", "E380");
    const events = { modules: [state("E323", { status: "registered" }), state("E380", { status: "registered" })], events: [general, resitWindow, early, late] };
    expect(windowOf(events, early.id)).toBeUndefined();
    // The Haupttermin's window closes before 20.03., but a main exam is no Nachholtermin's.
    expect(windowOf(events, late.id)?.event.id).toBe(general.id);
  });

  it("prefers an exam's own window outside the periods over the general one", () => {
    const e323 = exam("2027-01-21", "E323");
    const own = deadline("2026-12-01", "Anmeldung zur Klausur E323", { moduleCode: "E323", registration: { kind: "exam", from: "2026-12-01", until: "2027-01-10" } });
    expect(windowOf({ modules: [state("E323", { status: "registered" })], events: [general, own, e323] }, e323.id)?.event.id).toBe(own.id);
  });
});

describe("examOverview: after the exam", () => {
  it("no longer lists under Termin folgt a module whose exam this semester was written (bug: S100 on 20.02., P023)", () => {
    const overview = examOverview(
      studyData({ modules: [state("S100", { status: "registered" })], events: [exam("2027-02-08", "S100")] }),
      "2027-02-20",
    );
    expect(overview.dateToFollow).not.toContain("S100");
  });

  it("lists in the Nachholtermin a module failed in its Haupttermin, with no date there yet, and not under Termin folgt", () => {
    const overview = examOverview(
      studyData({ modules: [state("B180", { status: "failed", attempt: 1 })], events: [exam("2027-01-30", "B180")] }),
      "2027-03-09",
    );
    expect(overview.periods.map((p) => [p.period.sitting, p.due])).toEqual([
      ["resit", ["B180"]],
      ["main", []],
    ]);
    expect(overview.dateToFollow).not.toContain("B180");
  });

  it("lists a module the student chose for the Nachholtermin, but no failed third attempt", () => {
    const overview = examOverview(
      studyData({
        modules: [state("E101", { status: "running", examSitting: "resit" }), state("B180", { status: "failed", attempt: 3 })],
        events: [exam("2027-01-30", "B180")],
      }),
      "2027-02-20",
    );
    expect(overview.periods[0]?.due).toEqual(["E101"]);
  });
});
