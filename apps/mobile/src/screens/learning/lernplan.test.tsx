import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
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
vi.mock("./ChapterSheet", () => ({ ChapterSheet: () => null, setChapter: () => undefined }));

import { ModuleBars } from "./ModuleBars";
import { SUNDAY, testChapter, testChart, testModule } from "./planTesting";
import { WeekRest } from "./WeekRest";

const show = () => {
  const modules = [
    testModule("B180", [testChapter("B180", "IV", "2026-12-06")]),
    testModule("S100", [testChapter("S100", "2", SUNDAY, { share: 1 }), testChapter("S100", "3", "2026-11-29")]),
  ];
  state.snapshot = { plan: { modules, chart: testChart(modules), today: [], done: [] }, study: {} };
};

describe("Lernplan", () => {
  it("heads a wide page's week by its name and count, its rows by date, each saying it", () => {
    show();
    const text = renderUi(<WeekRest />, { width: 1366, height: 1024 }).text();
    expect(text).toMatch(
      /Diese Woche eingeplant.*noch 2 Kapitel · 2 Std\..*bis So 22\.11\..*bis So 29\.11\..*bis So 06\.12\./,
    );
  });

  it("starts the folded week's name at the row's edge, with nothing before it", () => {
    show();
    const row = renderUi(<WeekRest />).findByRole("button").children[0];
    const first = typeof row === "object" ? row.children[0] : undefined;
    expect(typeof first === "object" && first.style.width).toBeUndefined();
    expect(typeof first === "object" && first.children.length).toBeGreaterThan(0);
  });

  it("explains the bars' green, amber and mark", () => {
    show();
    const legend = renderUi(<ModuleBars />)
      .all()
      .find((n) => String(n.props.accessibilityLabel).startsWith("Legende"));
    expect(legend?.children).toHaveLength(3);
    expect(renderUi(<ModuleBars />).text()).toContain("verstandenüberfälligPlan bis heute");
  });
});
