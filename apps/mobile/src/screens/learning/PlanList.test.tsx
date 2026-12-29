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
const lists = vi.hoisted(() => ({ codes: [] as string[], asked: [] as string[][] }));
vi.mock("@studium-autopilot/core", async (original) => ({
  ...(await original<object>()),
  semesterModules: () => lists.codes,
  catalogModule: (_: unknown, code: string) => ({ code, ects: 6 }),
  planExam: () => ({ date: "2027-02-08", estimated: false }),
}));
vi.mock("../study/studyModel", () => ({ hasExam: () => true }));
const data = vi.hoisted(() => ({ missing: false }));
vi.mock("../today/useDataState", () => ({ useMissingData: () => ({ central: data.missing }) }));
vi.mock("./deckMenus", () => ({
  chooseFrom: (_: string, options: { label: string; onPress: () => void }[]) => {
    lists.asked.push(options.map((o) => o.label));
    options.at(-1)?.onPress();
  },
}));

import { PlanList } from "./PlanList";
import { testChapter, testModule } from "./planTesting";

const show = (codes: string[], planned: string[] = []) => {
  lists.codes = codes;
  lists.asked = [];
  const modules = planned.map((code) => testModule(code, [testChapter(code, "1", "2026-11-22")]));
  state.snapshot = { plan: { modules, lists: { central: [], own: [] } }, study: {}, timetable: {}, documents: {} };
  return renderUi(<PlanList />);
};
const kapitel = (code: string) => ({ pathname: "/kapitel", params: { code } });

describe("an empty Lernplan", () => {
  it("leads straight to the chapters of the only module", () => {
    press(show(["E210"]).findByLabel("Lernplan anlegen"));
    expect(testEnv.pushed).toEqual([kapitel("E210")]);
    expect(lists.asked).toEqual([]);
  });

  it("asks which module where there are several, and keeps their rows", () => {
    const page = show(["E210", "E230"]);
    expect(page.text()).toContain("Ohne Lernplan");
    press(page.findByLabel("Lernplan anlegen"));
    expect(lists.asked).toEqual([["E210 Modul E210", "E230 Modul E230"]]);
    expect(testEnv.pushed).toEqual([kapitel("E230")]);
  });

  it("without a module to plan says so and leads to Studium", () => {
    const page = show([]);
    expect(page.text()).toContain("In diesem Semester steht für kein Modul eine Prüfung an.");
    press(page.findByLabel("Module ansehen"));
    expect(testEnv.pushed).toEqual(["/studium?von=link"]);
  });

  it("claims nothing before the central data is loaded, and keeps the modules' rows", () => {
    data.missing = true;
    try {
      expect(show([]).text()).toBe("");
      const text = show(["E210"]).text();
      expect(text).toContain("Ohne Lernplan");
      expect(text).not.toContain("noch keine Kapitellisten");
    } finally {
      data.missing = false;
    }
  });

  it("has no button once one module has a plan", () => {
    const page = show(["B180", "E210"], ["B180"]);
    expect(page.text()).toContain("Ohne Lernplan");
    expect(page.text()).not.toContain("Lernplan anlegen");
  });
});
