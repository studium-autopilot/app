/** What the first semester lists as "wählbar" for a student with a profile: nothing that only another profile takes. */
import { expect, it } from "vitest";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import type { ModuleState } from "../plan/status";
import { profile, studyData } from "../testFixtures";
import { studyProgress } from "./progress";

const choosable = (id: ProgrammeId, track: string, modules: readonly ModuleState[] = []) => {
  const data = studyData({
    catalog: bundledCatalog(id),
    modules,
    profile: profile({ studyStart: "WS 2026/27", track }),
  });
  return studyProgress(data, "2026-12-14").semesters.flatMap((semester) => semester.choosable);
};

it("CMEPS's political science profile lists its four modules, not the Arabic ones", () => {
  expect(choosable("ma-cmeps-po2024", "politics").sort()).toEqual(["CMEPS-5a", "CMEPS-5b", "CMEPS-6a", "CMEPS-6b"]);
  expect(choosable("ma-cmeps-po2024", "arabic")).toEqual([]);
});

it("the M.A. Archäologie des Mittelalters lists no Profillinie without one, and one of the two history modules", () => {
  const id = "ma-archaeologie-des-mittelalters-und-der-neuzeit-po2021";
  expect(choosable(id, "standard")).toEqual(["AdM_MA_5", "AdM_MA_6"]);
  expect(choosable(id, "standard", [{ code: "AdM_MA_6", status: "planned" }])).toEqual([]);
});
