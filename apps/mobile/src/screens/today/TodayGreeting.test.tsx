import { describe, expect, it, vi } from "vitest";
import { renderUi, testEnv, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { TodayGreeting, type TodayGreetingProps } from "./TodayGreeting";

const row = (width: number, fontScale: number, props: Partial<TodayGreetingProps> = { search: true }) => {
  const tree = renderUi(<TodayGreeting today="2026-11-16" minute={9 * 60} name="Anna" {...props} />, {
    width,
    height: 852,
    fontScale,
  });
  const line = tree.findAllByType("View").find((view) => view.style.flexDirection === "row");
  return { tree, line, words: line ? textOf(line) : "" };
};

describe("TodayGreeting", () => {
  it("keeps a gap to the date only while it stands beside the greeting", () => {
    const beside = row(393, 1);
    expect(beside.words).toContain("16.");
    expect(beside.line?.style.gap).toBe(12);
    // The date under it: the greeting was planned for all the room up to the search button.
    const stacked = row(320, 1.7);
    expect(stacked.words).not.toContain("16.");
    expect(stacked.line?.style.gap ?? 0).toBe(0);
  });

  it("opens the search Studium's magnifier opens", () => {
    const button = row(393, 1).tree.findByLabel("Suchen");
    (button.props["onPress"] as () => void)();
    expect(testEnv.pushed).toEqual(["/studium/suche"]);
  });

  it("has the way to Mensa and Einstellungen only where the bar has none, and nothing beside a sidebar", () => {
    const names = (props: Partial<TodayGreetingProps>) =>
      row(393, 1, props)
        .tree.findAllByRole("button")
        .map((node) => node.props.accessibilityLabel);
    expect(names({ search: true })).toEqual(["Suchen"]);
    expect(names({ search: true, more: true })).toEqual(["Suchen", "Campus und Einstellungen"]);
    expect(names({})).toEqual([]);
  });
});
