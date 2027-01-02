/** Regression tests for catalog validation in `catalogIssues`. */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { NF_POINTS } from "../pointsFixtures";
import { catalog, POINTS } from "../testFixtures";
import { catalogIssues } from "./check";
import type { PointsScale } from "./gradeScale";
import type { ProgrammeCatalog, TrackRules } from "./types";

describe("catalogIssues", () => {
  it("flags a sum with min above max or duplicate block ids", () => {
    const economics = catalog.rules.economics as TrackRules;
    const broken: ProgrammeCatalog = {
      ...catalog,
      rules: {
        ...catalog.rules,
        economics: {
          ...economics,
          sums: [
            { blocks: ["compulsory", "focus"], min: 200, max: 100 },
            { blocks: ["compulsory", "compulsory"], min: 0, max: 84 },
          ],
        },
      },
    };
    const issues = catalogIssues(broken);
    expect(issues).toContain("economics: sum: min above max");
    expect(issues).toContain("economics: sum: duplicate block id");
  });

  it("bans : and + in a part catalog's track, source and gap ids", () => {
    const broken: ProgrammeCatalog = {
      ...NF_POINTS,
      tracks: [{ id: "std:a", name: "Standard" }],
      undecidedTrack: "std:a",
      rules: { "std:a": NF_POINTS.rules.standard as TrackRules },
      sources: [{ id: "src+1", title: "Source", url: "https://example.org" }],
      gaps: [{ id: "gap:1", modules: [], note: "Note" }],
    };
    const issues = catalogIssues(broken);
    expect(issues).toContain("part: id std:a holds : or +");
    expect(issues).toContain("part: id src+1 holds : or +");
    expect(issues).toContain("part: id gap:1 holds : or +");
  });

  it("checks that a points scale's toGrade table agrees with passedFrom", () => {
    const withTable = (toGrade: PointsScale["toGrade"]): ProgrammeCatalog => ({
      ...NF_POINTS,
      grades: { ...POINTS, toGrade },
    });
    // passedFrom is 4, but table passes only from 5 onwards -> asGrade(4) = 5.0 > 4.0.
    const shiftedUp = POINTS.toGrade
      .map((e) => (e.from === 4 ? { from: 5, grade: 4.0 } : e))
      .filter((e) => e.from !== 4.5);
    expect(catalogIssues(withTable(shiftedUp))).toContain("points: toGrade doesn't match passedFrom");
    // passedFrom is 4, but table already gives 4.0 at 3.5 -> asGrade(3.99) = 4.0 <= 4.0.
    const shiftedDown = POINTS.toGrade.map((e) => (e.from === 4 ? { from: 3.5, grade: 4.0 } : e));
    expect(catalogIssues(withTable(shiftedDown))).toContain("points: toGrade doesn't match passedFrom");
    // Valid table passes cleanly.
    expect(catalogIssues(NF_POINTS)).toEqual([]);
  });

  it("counts the exams a group's plain mean names", () => {
    const magister = bundledCatalog("magister-theologiae-po2015");
    const rules = magister.rules.standard as TrackRules;
    const [exams, ...rest] = rules.grade.groups;
    const broken = {
      ...magister,
      rules: { standard: { ...rules, grade: { groups: [{ ...exams, exams: 18 }, ...rest] } } },
    } as ProgrammeCatalog;
    expect(catalogIssues(broken).join()).toContain("orientation, foundation, advanced hold 19 exams, not 18");
  });
});
