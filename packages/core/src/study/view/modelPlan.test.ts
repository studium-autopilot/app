import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { ProgrammeCatalog, TrackRules } from "../rules/types";
import { modelPlanColumns } from "./modelPlan";

const ecoba = bundledCatalog("ecoba-po2023");
const firstSemester = (catalog: ProgrammeCatalog) =>
  Object.fromEntries(
    (modelPlanColumns(catalog, "economics", [])[0]?.cells ?? []).flatMap((cell) =>
      cell.kind === "module" ? [[cell.code, cell.orientation]] : [],
    ),
  );

describe("modelPlanColumns: the Orientierungsprüfung's modules", () => {
  it("marks a programme's modules by its track's rule", () => {
    expect(firstSemester(ecoba)).toMatchObject({ B110: "orientationExam", S100: "orientationExam", B180: null });
  });

  it("marks each module of a degree made of parts by its own part's rule, whose kind may differ", () => {
    const rules = ecoba.rules.economics as TrackRules;
    const part = (orientation: TrackRules["orientation"]) => ({
      track: "economics",
      blocks: [],
      totalEcts: 90,
      ...(orientation ? { orientation } : {}),
    });
    const parts = [
      part({ kind: "moduleDeadline", modules: ["B110", "S100"], requiredEcts: 12, deadlineStudySemester: 2 }),
      part({ modules: ["S110"], requiredEcts: 6, deadlineStudySemester: 2 }),
    ];
    const { orientation: _aggregate, ...withoutAggregate } = rules;
    const degree: ProgrammeCatalog = { ...ecoba, rules: { ...ecoba.rules, economics: { ...withoutAggregate, parts } } };
    expect(firstSemester(degree)).toMatchObject({
      B110: "moduleDeadline",
      S100: "moduleDeadline",
      S110: "orientationExam",
      E101: null,
      B180: null,
    });
  });
});
