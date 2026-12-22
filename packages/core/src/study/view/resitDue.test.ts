import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { ProgrammeCatalog } from "../rules/types";
import { exam, state, studyData } from "../testFixtures";
import { examOverview } from "./examOverview";

// An invented degree of two bundled programmes under different general parts: EcoBA under BRPO 2021 (three attempts) and the
// B.A. Computerlinguistik under its own AT of 2014 (two). The composed id gives the first part's for all.
const ecoba = bundledCatalog("ecoba-po2023");
const cl = bundledCatalog("ba-computerlinguistik-po2014");
const degree = (major: ProgrammeCatalog, minor: ProgrammeCatalog): ProgrammeCatalog => ({
  ...ecoba,
  id: `krpo2021:${major.id}+${minor.id}`,
  modules: [...major.modules, ...minor.modules],
  composition: {
    frame: "krpo2021",
    parts: [
      { id: major.id, role: "major", name: "Hauptfach", department: "test" },
      { id: minor.id, role: "minor", name: "Nebenfach", department: "test" },
    ],
    missing: [],
  },
});

/** Both modules failed in the Haupttermin of WS 2026/27, each in its second attempt; Prüfungen's Nachholtermin card on 09.03. */
function resitAfterSecondAttempt(catalog: ProgrammeCatalog) {
  const modules = [
    state("B110", { status: "failed", attempt: 2 }),
    state("ISCL-BA-01", { status: "failed", attempt: 2 }),
  ];
  const events = [exam("2027-01-30", "B110"), exam("2027-01-30", "ISCL-BA-01")];
  return examOverview(studyData({ catalog, modules, events }), "2027-03-09").periods[0];
}

describe("resitDue in a degree made of parts", () => {
  it("gives a failed module its own part's attempts, not the first part's", () => {
    // EcoBA's B110 has a third attempt, Computerlinguistik's ISCL-BA-01 none, whichever part comes first.
    expect(resitAfterSecondAttempt(degree(cl, ecoba))).toMatchObject({ period: { sitting: "resit" }, due: ["B110"] });
    expect(resitAfterSecondAttempt(degree(ecoba, cl))).toMatchObject({ period: { sitting: "resit" }, due: ["B110"] });
  });

  it("still lists a first failed attempt in a part with two", () => {
    const overview = examOverview(
      studyData({
        catalog: degree(ecoba, cl),
        modules: [state("ISCL-BA-01", { status: "failed", attempt: 1 })],
        events: [exam("2027-01-30", "ISCL-BA-01")],
      }),
      "2027-03-09",
    );
    expect(overview.periods[0]?.due).toEqual(["ISCL-BA-01"]);
  });

  it("never emits a module whose attempts are exhausted in due or dateToFollow even when examSitting is set to resit", () => {
    const exhausted = state("B110", {
      status: "failed",
      attempt: 3,
      examSitting: "resit",
      plannedSemester: "WS 2026/27",
    });
    const overview = examOverview(
      studyData({ catalog: ecoba, modules: [exhausted], events: [exam("2027-01-30", "B110")] }),
      "2027-03-09",
    );
    expect(overview.periods[0]).toMatchObject({ period: { sitting: "resit" }, due: [] });
    expect(overview.dateToFollow).not.toContain("B110");

    // Per-part maxAttempts (2 for Computerlinguistik) also excludes exhausted modules from dateToFollow.
    const clExhausted = state("ISCL-BA-01", {
      status: "failed",
      attempt: 2,
      examSitting: "resit",
      plannedSemester: "WS 2026/27",
    });
    const composed = examOverview(
      studyData({ catalog: degree(ecoba, cl), modules: [clExhausted], events: [exam("2027-01-30", "ISCL-BA-01")] }),
      "2027-03-09",
    );
    expect(composed.periods[0]).toMatchObject({ period: { sitting: "resit" }, due: [] });
    expect(composed.dateToFollow).not.toContain("ISCL-BA-01");
  });
});
