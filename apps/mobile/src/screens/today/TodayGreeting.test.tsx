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

const row = (width: number, fontScale: number, props: Partial<TodayGreetingProps> = {}) => {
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

  it("keeps the greeting on one line with the search, and the date with the semester on one under it, on every iPhone", () => {
    const number = (value: unknown) => (typeof value === "number" ? value : 0);
    for (const today of ["2026-12-24", "2026-09-30", "2026-09-10", "2026-11-16", "2027-05-01"])
      for (const width of [320, 375, 390, 393, 402, 414, 420, 428, 430, 440])
        for (const name of ["", "Anna", "Philip"])
          for (const minute of [60, 9 * 60, 14 * 60, 20 * 60]) {
            const second = semesterForms(3, "WS 2026/27");
            const { tree, line } = row(width, 1, { today, name, minute, second });
            const [greeting, end] = (line?.children ?? []) as UiNode[];
            const first = greeting?.children[0] as UiNode;
            const said = `${today} ${width} ${name} ${minute}: ${tree.roots.map(textOf).join(" ")}`;
            const search = ((end?.children ?? []) as UiNode[]).reduce((sum, { style }) => sum + number(style.width), 0);
            expect(search, said).toBe(40);
            expect(textOf(first), said).toContain(name);
            expect(
              displayWidth(textOf(first), number(first.style.fontSize)) + search + number(end?.style.marginRight),
              said,
            ).toBeLessThanOrEqual(width - 16);
            const under = tree.findAllByType("View").find((view) => view.style.justifyContent === "space-between");
            const [date, semester] = (under?.children ?? []) as UiNode[];
            // The date as wide as an iPhone draws it, measured on the simulator.
            const dated = textWidth(textOf(date as UiNode), "semibold", 13) * 1.015;
            const taken = dated + number(under?.style.gap) + textWidth(textOf(semester as UiNode), "regular", 12);
            expect(taken, said).toBeLessThanOrEqual(width - 16);
          }
  });

  it("opens the search Studium's magnifier opens", () => {
    const button = row(393, 1).tree.findByLabel("Suchen");
    (button.props["onPress"] as () => void)();
    expect(testEnv.pushed).toEqual(["/studium/suche"]);
  });
});
