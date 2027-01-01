/**
 * M.Sc. Kognitionswissenschaft, PO 2022 and PO 2018, with invented students of each track (the Bachelor they came with): a
 * complete plan passes, a typical mistake fails, and the Gesamtnote is worked out by hand: one decimal under the MRPO 2021, two
 * under the Allgemeiner Teil of 2012, both cut.
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import { catalogModuleInText } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import { overallGrade } from "./grade";
import { planCheck } from "./plan";

const planned = (codes: readonly string[]): ModuleState[] => codes.map((code) => ({ code, status: "planned" }));
const passed = (code: string, grade: number): ModuleState => ({ code, status: "passed", grade });
const failing = (check: ReturnType<typeof planCheck>) =>
  check.blocks.filter((b) => b.state !== "ok").map((b) => [b.block, b.state]);

const po2022 = bundledCatalog("msc-kognitionswissenschaft-po2022");
const po2018 = bundledCatalog("msc-kognitionswissenschaft-po2018");
const shared = ["MKOGP1", "MKOGP2", "MKOGP3", "MKOGP4", "MKOGP5"];
const electives = ["MKOGW2", "MKOGW3", "MKOGW4", "MKOGW5", "MKOGW6", "MKOGW30"];
const more = ["MKOGW7", "MKOGW8", "MKOGW19"];

describe.each([
  [
    "PO 2022",
    po2022,
    [...shared, "MKOGP6"],
    {
      kogwis: more,
      lifeSciences: ["INFM1110", "INFM2420"],
      informatik: ["MKOGQ1", "MKOGQ2", "MKOGQ3"],
    },
  ],
  [
    "PO 2018",
    po2018,
    [...shared, "INFO-4182"],
    {
      kogwis: more,
      lifeSciences: ["INFM1110", "INFM2410"],
      informatik: ["KOGM18-KOGM1210", "KOGM18-MKOGQ1", "KOGM18-KOGM2210"],
    },
  ],
])("M.Sc. Kognitionswissenschaft, %s", (_po, catalog, compulsory, extra) => {
  it.each(["kogwis", "lifeSciences", "informatik"] as const)(
    "passes a complete plan of 120 CP in track %s",
    (track) => {
      const check = planCheck(catalog, planned([...compulsory, ...electives, ...extra[track]]), [], track);
      expect(failing(check)).toEqual([]);
      expect(check.ok).toBe(true);
      expect(check.blocks.reduce((sum, b) => sum + b.ects, 0)).toBe(120);
    },
  );

  it("fails a life sciences plan with two programming lectures instead of one and the theory", () => {
    const states = planned([...compulsory, ...electives, "INFM1110", "INFM1120"]);
    expect(failing(planCheck(catalog, states, [], "lifeSciences"))).toEqual([
      ["programming", "over"],
      ["theory", "under"],
    ]);
  });
});

describe("the Gesamtnote", () => {
  // (6 · 1,3 + 12 · 2,3 + 6 · 1,7 + 30 · 1,7) / 54 = 96,6 / 54 = 1,788…
  const transcript = [passed("MKOGP1", 1.3), passed("MKOGP4", 2.3), passed("MKOGW2", 1.7), passed("MKOGP5", 1.7)];

  it("has one decimal under PO 2022 (BT § 13, MRPO 2021) and two under PO 2018 (AT 2012 § 21 Abs. 2 S. 2)", () => {
    expect(overallGrade(po2022, transcript, "kogwis").grade).toBe(1.7);
    expect(overallGrade(po2018, transcript, "kogwis").grade).toBe(1.78);
  });
});

describe("KOGM1210", () => {
  it("names the cross-entry module of 6 CP in a PO 2018 student's titles", () => {
    expect(catalogModuleInText(po2018, "KOGM1210 Klausur")).toMatchObject({ code: "KOGM18-KOGM1210", ects: 6 });
  });
});
