import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { OTHER_PROGRAMME } from "../catalog/other";
import { deadline, profile } from "../testFixtures";
import { isRelevantEvent } from "./relevance";

const today = "2026-12-11";
const orientationDeadline = deadline("2028-09-30", "Orientierungsprüfung: Frist", { orientationCohort: "WS 2026/27" });

function concerns(programme: string, track: string, studyStart = "WS 2026/27"): boolean {
  const data = { catalog: bundledCatalog(programme), profile: profile({ programme, track, studyStart }), modules: [] };
  return isRelevantEvent(orientationDeadline, data, today);
}

describe("isRelevantEvent", () => {
  it("brings the Orientierungsprüfung's deadline only to its cohort of a programme whose regulations have one", () => {
    expect(concerns("ecoba-po2023", "economics")).toBe(true);
    expect(concerns("ecoba-po2023", "economics", "SS 2027")).toBe(false);
    expect(concerns("nf-vwl-po2023", "standard")).toBe(true);
    // The Triple Degree has one too, which its catalog can't express (`unchecked`): the programme's other tracks say so.
    expect(concerns("bsc-ie-po2023", "tripleDegree")).toBe(true);
    for (const [programme, track] of [["msc-economics-po2023", "standard"], ["med-wirtschaftswissenschaft-po2018", "withThesis"], ["bed-wiwi-po2015", "withoutThesis"], [OTHER_PROGRAMME, "all"]] as const) {
      expect(concerns(programme, track), programme).toBe(false);
    }
  });
});
