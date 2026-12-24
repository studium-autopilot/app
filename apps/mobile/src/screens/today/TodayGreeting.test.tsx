import { describe, expect, it, vi } from "vitest";
import { renderUi, testEnv, textOf, type UiNode } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { displayWidth, textWidth } from "../../ui/text";
import { TodayGreeting, type TodayGreetingProps } from "./TodayGreeting";
import { semesterForms } from "./todayHead";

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

  // In C the round button stands after the search: "Guten" broke from "Tag" on Thursday, 24 December, on a 402 pt iPhone.
  it.each([
    ["the search alone", { search: true }],
    ["the search and the round button", { search: true, more: true }],
  ])("keeps the greeting on one line beside the date and %s, on every iPhone", (_, buttons) => {
    const number = (value: unknown) => (typeof value === "number" ? value : 0);
    for (const today of ["2026-12-24", "2026-09-30", "2026-09-10", "2026-11-16", "2027-05-01"])
      for (const width of [320, 375, 390, 393, 402, 414, 420, 428, 430, 440])
        for (const name of ["", "Anna", "Alexandra", "Maria Johanna"])
          for (const minute of [60, 9 * 60, 14 * 60, 20 * 60]) {
            const { line } = row(width, 1, { ...buttons, today, name, minute, second: semesterForms(3, "WS 2026/27") });
            const [greeting, end] = (line?.children ?? []) as UiNode[];
            const [date, ...drawn] = (end?.children ?? []) as UiNode[];
            const first = greeting?.children[0] as UiNode;
            const words = displayWidth(textOf(first), number(first.style.fontSize));
            // The date as wide as an iPhone draws it, measured on the simulator.
            const dated = textWidth(textOf(date?.children[0] as UiNode), "semibold", 13) * 1.015;
            const boxes = drawn.reduce((sum, { style }) => sum + number(style.width) + number(style.marginLeft), 0);
            const taken = words + number(line?.style.gap) + dated + boxes + number(end?.style.marginRight);
            expect(taken, `${today} ${width} ${name} ${minute}: ${textOf(line as UiNode)}`).toBeLessThanOrEqual(
              width - 16,
            );
          }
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
