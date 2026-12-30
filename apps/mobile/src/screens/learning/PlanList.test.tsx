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
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16", ms: 0 }) }));
vi.mock("../model/modules", () => ({
  moduleShort: (_: unknown, code: string) => `Modul ${code}`,
  useModuleColour: () => () => "#336699",
}));
const data = vi.hoisted(() => ({ missing: false }));
vi.mock("../today/useDataState", () => ({ useMissingData: () => ({ central: data.missing }) }));

import { EMPTY_PLAN } from "../../services/planView";
import { PlanList } from "./PlanList";
import { PlanSettingsSheet } from "./PlanSettingsSheet";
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

describe("the Lernplan's settings", () => {
  const sheet = (first?: boolean) => {
    const study = { catalog: { grades: { steps: [], passed: 4 } }, profile: { targetGrade: null } };
    state.snapshot = { plan: EMPTY_PLAN, study };
    const setup =
      first === undefined ? undefined : { first, minutes: [15, 0, 0, 0, 0, 0, 0], onMinutes: () => undefined };
    return renderUi(<PlanSettingsSheet visible onClose={() => undefined} {...(setup ? { setup } : {})} />).text();
  };
  it("don't offer the plan's start while its first question is open: choosing one would close it unanswered", () => {
    expect(sheet(true)).not.toContain("Plan beginnt");
    expect(sheet(false)).toContain("Plan beginnt");
    expect(sheet()).toContain("Plan beginnt");
  });
  it("show the study time the question's page has, not yet stored", () => {
    expect(sheet(true)).toContain("15 Min.");
    expect(sheet()).not.toContain("15 Min.");
  });
});
