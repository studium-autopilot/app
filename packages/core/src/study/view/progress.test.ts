import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { studyRulesOf } from "../regulations/registry";
import type { ProgrammeCatalog, TrackRules } from "../rules/types";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "./progress";

// An invented degree of two bundled programmes whose thesis topic rounds differ: EcoBA's in June/July of the 4th study semester,
// the B.Sc. Psychologie's in November of the 5th. The composed id gives the first part's thesis rules for all.
const ecoba = bundledCatalog("ecoba-po2023");
const psychologie = bundledCatalog("bsc-psychologie-po2026");
const degree = (thesis: string): ProgrammeCatalog => ({
  ...ecoba,
  id: `krpo2021:${ecoba.id}+${psychologie.id}`,
  rules: { ...ecoba.rules, economics: { ...(ecoba.rules.economics as TrackRules), thesis } },
  composition: {
    frame: "krpo2021",
    parts: [
      { id: ecoba.id, role: "major", name: "EcoBA", department: "wiwi" },
      { id: psychologie.id, role: "minor", name: "Psychologie", department: "psychologie" },
    ],
    missing: [],
  },
});

const allocation = (catalog: ProgrammeCatalog) =>
  studyProgress(studyData({ catalog, profile: profile({ studyStart: "WS 2026/27" }) }), "2026-12-14").milestones.find(
    (m) => m.kind === "thesisAllocation",
  );

describe("the thesis topic round in a degree made of parts", () => {
  it("follows the part that holds the thesis, as the rules card does, not the first part's", () => {
    expect(studyRulesOf(degree("PSYTHES").id)?.thesis?.allocation?.studySemester).toBe(4);
    expect(allocation(degree("PSYTHES"))).toMatchObject({ studySemester: 5, months: [11], date: "2028-11-01" });
    expect(allocation(degree("BA302"))).toMatchObject({ studySemester: 4, months: [6, 7] });
  });
});
