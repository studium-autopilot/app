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

  const styleOf = (tree: ReturnType<typeof row>["tree"], words: string) =>
    tree.findAllByType("Text").find((text) => textOf(text) === words)?.style;

  it("lets the date and the semester shrink where a phone's font runs wider than the estimate", () => {
    const { tree } = row(393, 1, { second: ["3. FS · WS 2026/27"] });
    expect(styleOf(tree, "Montag, 16. November")).toMatchObject({ flexShrink: 1 });
    expect(styleOf(tree, "3. FS · WS 2026/27")).toMatchObject({ flexShrink: 1, textAlign: "right" });
  });

  it("puts the semester at the left under the date where each has its own line", () => {
    const { tree } = row(320, 2.35, { second: ["12. FS · WS 2026/27"] });
    expect(tree.findAllByType("View").some((view) => view.style.justifyContent === "space-between")).toBe(false);
    expect(styleOf(tree, "12. FS · WS 2026/27")?.textAlign).not.toBe("right");
  });

  it("reads a long name as one sentence, its lines under each other", () => {
    const { tree, words } = row(393, 1, { name: "Maria Johanna Katharina", second: ["3. FS · WS 2026/27"] });
    expect(words).toBe("Guten Morgen,");
    expect(tree.findByLabel("Guten Morgen, Maria Johanna Katharina").props["accessibilityRole"]).toBe("header");
  });

  it("opens the search Studium's magnifier opens", () => {
    const button = row(393, 1).tree.findByLabel("Suchen");
    (button.props["onPress"] as () => void)();
    expect(testEnv.pushed).toEqual(["/studium/suche"]);
  });
});
