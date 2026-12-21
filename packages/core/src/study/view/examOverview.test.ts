import { describe, expect, it } from "vitest";
import { deadline, exam, profile, state, studyData } from "../testFixtures";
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
});
