import { describe, expect, it } from "vitest";
import { catalogWith, deadline, exam, focusModule, profile, state, studyData } from "../testFixtures";
import { bundledCatalog } from "../catalog/registry";
import { examOverview } from "./examOverview";

describe("examOverview", () => {
  const general = deadline("2026-12-07", "Prüfungsanmeldung Haupttermin WS 2026/27", {
    registration: { kind: "exam", from: "2026-12-07", until: "2027-01-18" },
  });
  const resitWin = deadline("2027-03-08", "Prüfungsanmeldung Nachholtermin WS 2026/27", {
    resit: true,
    registration: { kind: "exam", from: "2027-03-08", until: "2027-03-15" },
  });

  it("assigns per-exam plan windows vs general period windows, never mixes sittings, and leaves interim tests without a window", () => {
    const brand = exam("2026-12-14", "B321", { id: "central:pruefungsplan-ws-2026-27-b321b-ht" });
    const marketing = exam("2027-02-01", "B321", { id: "central:pruefungsplan-ws-2026-27-b321k-ht" });
    const brandWin = deadline("2026-11-01", "Anmeldung Brand", {
      id: "central:pruefungsplan-ws-2026-27-b321b-ht-anmeldung",
      moduleCode: "B321",
      registration: { kind: "exam", from: "2026-11-01", until: "2026-12-09" },
    });
    const test = exam("2027-02-01", "S100", { interimTest: true, title: "Zwischentest S100" });
    const resit = exam("2027-04-01", "B110", { resit: true });
    const overview = examOverview(
      studyData({
        modules: [
          state("B321", { status: "registered" }),
          state("B110", { status: "registered", examSitting: "resit" }),
        ],
        events: [general, resitWin, brandWin, brand, marketing, test, resit],
      }),
      "2026-12-06",
    );
    expect(overview.registrationOf[brand.id]?.event.id).toBe(brandWin.id);
    expect(overview.registrationOf[marketing.id]?.event.id).toBe(general.id);
    expect(overview.registrationOf[resit.id]?.event.id).toBe(resitWin.id);
    expect(overview.registrationOf[test.id]).toBeUndefined();
  });

  it("drops earlier-cohort passed exams and moves failed main-sitting exams to resit due list", () => {
    const passed = examOverview(
      studyData({
        profile: profile({ studyStart: "WS 2025/26" }),
        modules: [
          state("B110", { status: "passed", grade: 2.3, plannedSemester: "WS 2025/26" }),
          state("B180", { status: "passed", grade: 1.7, plannedSemester: "WS 2026/27" }),
        ],
        events: [exam("2027-02-06", "B110"), exam("2027-01-30", "B180")],
      }),
      "2027-02-08",
    );
    expect(passed.periods[0]?.exams.map((e) => e.moduleCode)).toEqual(["B180"]);

    const failed = examOverview(
      studyData({ modules: [state("B180", { status: "failed", attempt: 1 })], events: [exam("2027-01-30", "B180")] }),
      "2027-03-09",
    );
    expect(failed.periods[0]).toMatchObject({ period: { sitting: "resit" }, due: ["B180"] });
    expect(failed.dateToFollow).not.toContain("B180");
  });

  it("lets only an exam wait for its date, and keeps the other modules listed, a registered Hausarbeit too", () => {
    const forms = {
      X901: "Hausarbeit",
      X902: "Portfolio",
      X903: "Klausur oder Hausarbeit",
      X904: "Mündliche Prüfung (20 Min.)",
      X905: "",
      X906: "Hausarbeit",
    };
    const catalog = catalogWith(
      ...Object.entries(forms).map(([code, assessment]) => focusModule(code, [], 6, { assessment })),
    );
    const modules = Object.keys(forms).map((code) =>
      state(code, { status: code === "X906" ? "registered" : "running" }),
    );
    const overview = examOverview(studyData({ catalog, modules }), "2026-12-06");
    const own = (codes: readonly string[]) => codes.filter((code) => code in forms);
    expect(own(overview.undated)).toEqual(Object.keys(forms));
    expect(own(overview.dateToFollow)).toEqual(["X903", "X904", "X905"]);
    expect(own(overview.withoutDate)).toEqual(["X901", "X902", "X906"]);
    // A dated one leaves both lists, a Hausarbeit's too.
    const dated = examOverview(studyData({ catalog, modules, events: [exam("2027-02-02", "X901")] }), "2026-12-06");
    expect(dated.periods[0]?.exams.map((e) => e.moduleCode)).toContain("X901");
    expect(dated.undated).not.toContain("X901");
  });

  it("tells a plan without modules from a semester whose modules are done", () => {
    const today = "2026-12-06";
    const informatik = bundledCatalog("msc-informatik-po2021");
    const track = Object.keys(informatik.rules)[0] ?? "";
    const empty = studyData({ catalog: informatik, profile: profile({ track }) });
    expect(examOverview(empty, today)).toMatchObject({ nonePlanned: true, undated: [] });
    const code = informatik.modules[0]?.code ?? "";
    const done = [state(code, { status: "passed", plannedSemester: "WS 2026/27" })];
    expect(examOverview({ ...empty, modules: done }, today)).toMatchObject({ nonePlanned: false, undated: [] });
  });
});
