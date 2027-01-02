import { bundledCatalog, planForStart } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { factLine } from "./ModuleFactLines";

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
