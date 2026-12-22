import { bundledCatalog, type StudyData, type StudyProgress } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { planColumns } from "./semesterPlan";

describe("planColumns", () => {
  it("gives every marker a unique key when two milestones of the same kind and part fall in one semester", () => {
    const study = {
      catalog: bundledCatalog("ecoba-po2023"),
      modules: [],
      profile: { track: "economics" },
    } as unknown as StudyData;
    const semester = { name: "WS 2027/28", start: "2027-10-01", end: "2028-03-31" };
    const progress = {
      semesters: [
        {
          entry: { semester, studySemester: 3, leave: false },
          when: "future",
          plannedEcts: 0,
          earnedEcts: 0,
          modules: [],
          open: [],
        },
      ],
      journey: { stations: [{ entry: { semester, studySemester: 3, leave: false }, extra: false }] },
      milestones: [
        {
          kind: "abroadApplication",
          date: "2027-11-15",
          studySemester: 3,
          done: null,
          past: false,
          estimated: false,
          part: 0,
        },
        {
          kind: "abroadApplication",
          date: "2028-01-15",
          studySemester: 3,
          done: null,
          past: false,
          estimated: false,
          part: 0,
        },
      ],
    } as unknown as StudyProgress;
    const [column] = planColumns(study, progress, (kind) => kind);
    const keys = column?.markers.map((marker) => marker.key) ?? [];
    expect(keys).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
  });
});
