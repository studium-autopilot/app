import { describe, expect, it, vi } from "vitest";
import { press, renderUi, testEnv } from "../../ui/testing/renderUi";
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
const state = vi.hoisted(() => ({ snapshot: {} as Record<string, unknown> }));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useActions: () => ({ learning: { chapterSuggestions: async () => [] } }),
  useSnapshotSelector: <T,>(select: (s: typeof state.snapshot) => T) => select(state.snapshot),
}));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
vi.mock("../model/modules", () => ({
  moduleShort: (_: unknown, code: string) => `Modul ${code}`,
  useModuleColour: () => () => "#336699",
}));
const data = vi.hoisted(() => ({ missing: false }));
vi.mock("../today/useDataState", () => ({ useMissingData: () => ({ central: data.missing }) }));

import { PlanList } from "./PlanList";
import { testChapter, testModule } from "./planTesting";

const show = (codes: string[], planned: string[] = []) => {
  const modules = planned.map((code) => testModule(code, [testChapter(code, "1", "2026-11-22")]));
  const without = codes.map((moduleCode) => ({ moduleCode, exam: "2027-02-08", examEstimated: false }));
  state.snapshot = { plan: { modules, without, lists: { central: [], own: [] } }, study: {}, documents: {} };
  return renderUi(<PlanList />);
};

describe("the modules without a Lernplan", () => {
  it("are a row each that leads to their chapters", () => {
    const page = show(["E210", "E230"], ["B180"]);
    expect(page.text()).toContain("Ohne Lernplan");
    press(page.all().find((n) => n.props.accessibilityRole === "button")!);
    expect(testEnv.pushed).toEqual([{ pathname: "/kapitel", params: { code: "E210" } }]);
  });

  it("say so when the semester has no exam to plan for, and lead to Studium", () => {
    const page = show([]);
    expect(page.text()).toContain("In diesem Semester steht für kein Modul eine Prüfung an.");
    press(page.findByLabel("Module ansehen"));
    expect(testEnv.pushed).toEqual(["/studium?von=link"]);
  });

  it("claim nothing before the central data is loaded", () => {
    data.missing = true;
    try {
      expect(show([]).text()).toBe("");
    } finally {
      data.missing = false;
    }
  });
});
