/**
 * What a semester lists as "wählbar": only modules the student's track still has a place for, and in the Informatik, Mathematik
 * and Physik programmes only in a semester of the term they start in (the plans start in winter, so odd semesters are winters).
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "./progress";

const choosable = (
  track: string,
  modules: readonly ModuleState[] = [],
  catalog = bundledCatalog("msc-kognitionswissenschaft-po2018"),
) => {
  const data = studyData({ catalog, modules, profile: profile({ studyStart: "WS 2026/27", track }) });
  return studyProgress(data, "2026-12-14").semesters.flatMap((semester) => semester.choosable);
};

describe("wählbare Module", () => {
  it("leaves out what only another track takes", () => {
    expect(choosable("kogwis")).toContain("MKOGW18");
    expect(choosable("informatik")).not.toContain("MKOGW18");
    expect(choosable("kogwis")).not.toContain("INFM1110");
    expect(choosable("lifeSciences")).toEqual(expect.arrayContaining(["INFM1110", "INFM1120"]));
  });

  it("leaves out the rest of a one-of-two block once one is chosen, until that one is failed", () => {
    expect(choosable("lifeSciences", [{ code: "INFM1110", status: "planned" }])).not.toContain("INFM1120");
    expect(choosable("lifeSciences", [{ code: "INFM1110", status: "failed" }])).toContain("INFM1120");
  });

  it("leaves out the other seminars of the M.Sc. Medizininformatik once one is chosen, unless they count elsewhere", () => {
    const catalog = bundledCatalog("msc-medizininformatik-po2021");
    for (const track of ["variantA", "variantB", "variantC"]) {
      expect(choosable(track, [], catalog)).toEqual(expect.arrayContaining(["BIO-4322", "MEDZ-4521"]));
      const left = choosable(track, [{ code: "MEDZ-4520", status: "planned" }], catalog);
      expect(left).not.toContain("BIO-4322");
      expect(left).toContain("MEDZ-4521");
    }
  });
});

it.each([
  ...["bsc-mathematik-po2026", "bsc-mathematik-po2020", "msc-mathematik-po2026", "msc-mathematik-po2019"],
  ...["msc-mathematical-physics-po2026", "msc-mathematical-physics-po2019"],
  ...["msc-astro-and-particle-physics-po2025", "msc-astro-and-particle-physics-po2017"],
  ...["msc-kognitionswissenschaft-po2022", "msc-kognitionswissenschaft-po2018", "bsc-medizininformatik-po2021"],
  ...["msc-medizininformatik-po2021", "msc-medieninformatik-po2021", "nf-informatik-po2021"],
])("%s starts every module in a term it is offered in", (id) => {
  const catalog = bundledCatalog(id);
  const starts = (code: string, semester: number) => {
    const offered = catalog.modules.find((m) => m.code === code)?.offered ?? [];
    return offered.length === 0 || offered.includes(semester % 2 === 1 ? "winter" : "summer");
  };
  const wrong = catalog.modules.filter((m) => !starts(m.code, m.recommendedSemester)).map((m) => m.code);
  for (const { modelPlan } of Object.values(catalog.rules)) {
    const first = new Map<string, number>();
    for (const entry of modelPlan) {
      if (entry.kind === "module")
        first.set(entry.code, Math.min(entry.studySemester, first.get(entry.code) ?? Infinity));
    }
    for (const [code, semester] of first) if (!starts(code, semester)) wrong.push(code);
  }
  expect(wrong).toEqual([]);
});
