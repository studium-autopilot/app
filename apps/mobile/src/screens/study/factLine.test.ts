import { bundledCatalog, planForStart } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { factLine } from "./factLine";

const catalog = bundledCatalog("bed-katholische-theologie-po2015");
const line = (studyStart: string, code: string) => {
  const own = planForStart(catalog, { studyStart, leaveSemesters: [] });
  return factLine(
    own.modules.find((m) => m.code === code)!,
    false,
    "ects",
  ).replace(/\u00a0/g, " ");
};

describe("the facts of a module that runs every second year", () => {
  it("name the student's own semester and say how often it runs", () => {
    expect(line("WS 2026/27", "LHS 1")).toContain("3. FS · WS alle zwei Jahre");
    expect(line("WS 2025/26", "LHS 1")).toContain("5. FS · WS alle zwei Jahre");
    expect(line("WS 2026/27", "LHS 6")).toMatch(/5\. FS · WS · /);
  });

  it("name no semester after a start in summer", () => {
    expect(line("SS 2026", "LHS 1")).not.toContain("FS");
    expect(line("SS 2026", "LHS 1")).toContain("WS alle zwei Jahre");
  });
});
