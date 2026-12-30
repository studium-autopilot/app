import { expect, it, vi } from "vitest";
import { press, renderUi } from "../../ui/testing/renderUi";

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
  // The device never finishes looking: the page as it stands until the proposals are there.
  useActions: () => ({ learning: { chapterSuggestions: () => new Promise(() => undefined) } }),
  useSnapshotSelector: <T,>(select: (s: typeof state.snapshot) => T) => select(state.snapshot),
}));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
vi.mock("./useHandoff", () => ({ useHandoff: () => ({ linked: [], assistant: null, end: () => undefined }) }));
vi.mock("./AssistantChangesLine", () => ({ AssistantChangesLine: () => null }));
vi.mock("./PlanSetupAssistant", () => ({ PlanSetupAssistant: () => null }));
vi.mock("./ModuleStand", () => ({ ModuleStand: () => null }));

import { publishedCalendar } from "@studium-autopilot/core";
import { EMPTY_PLAN } from "../../services/planView";
import { PlanSetup } from "./PlanSetup";
import { SUNDAY, testChapter, testModule } from "./planTesting";

it("makes no plan while the device still looks for the chapters of a module without any", () => {
  const asked: unknown[] = [];
  const made = (without: readonly unknown[]) => {
    const modules = [testModule("S100", [testChapter("S100", "1", SUNDAY)])];
    state.snapshot = {
      plan: { ...EMPTY_PLAN, modules, without },
      assistantChanges: [],
      study: { calendar: publishedCalendar(), catalog: { modules: [] } },
    };
    const page = (
      <PlanSetup
        minutes={null}
        onMinutes={() => undefined}
        onDays={() => undefined}
        onUnlock={async (answer) => asked.push(answer) > 0}
      />
    );
    return press(renderUi(page).findByLabel("Lernplan erstellen"));
  };
  expect(made([{ moduleCode: "E210", exam: "2027-02-08", examEstimated: false }])).toBe(false);
  expect(asked, "E210 would be left out for good").toEqual([]);
  expect(made([])).toBe(true);
  expect(asked).toHaveLength(1);
});
