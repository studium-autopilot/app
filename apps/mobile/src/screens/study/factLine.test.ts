import { bundledCatalog, planForStart } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { factLine } from "./factLine";

const catalog = bundledCatalog("bed-katholische-theologie-po2015");
const line = (studyStart: string, code: string, running = false, of = catalog) => {
  const own = planForStart(of, { studyStart, leaveSemesters: [] });
  return factLine(
    own.modules.find((m) => m.code === code)!,
    running,
  ).replace(/\u00a0/g, " ");
};

describe("the facts of a module that runs every second year", () => {
  it("name the student's own semester and say how often it runs", () => {
    expect(line("WS 2026/27", "LHS 1")).toContain("3. FS · WS alle zwei Jahre");
    expect(line("WS 2025/26", "LHS 1")).toContain("5. FS · WS alle zwei Jahre");
    expect(line("WS 2026/27", "LHS 6")).toMatch(/5\. FS · WS · /);
  });

  it("say so while the module is running too, where every other module leaves its term out", () => {
    expect(line("WS 2024/25", "LHS 3", true)).toContain("5. FS · WS und SS alle zwei Jahre");
    expect(line("WS 2024/25", "LHS 6", true)).toMatch(/5\. FS · (?!WS|SS)/);
    const magister = bundledCatalog("magister-theologiae-po2015");
    expect(line("WS 2024/25", "MGP 5", true, magister)).toContain("5. FS · WS alle zwei Jahre");
    // Runs every year, though it moves with the others.
    expect(line("WS 2025/26", "MGP 9", true, magister)).not.toContain("WS");
  });

  it("name no semester after a start in summer", () => {
    expect(line("SS 2026", "LHS 1")).not.toContain("FS");
    expect(line("SS 2026", "LHS 1")).toContain("WS alle zwei Jahre");
  });
});
