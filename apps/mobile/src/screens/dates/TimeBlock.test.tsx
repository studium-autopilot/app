import { expect, it, vi } from "vitest";
import { cleanText, renderUi, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { SHRINK } from "../../ui";
import { PALETTES } from "../../ui/tokens";
import type { TimedItem } from "./dayItems";
import { TimeBlock } from "./TimeBlock";

const item = (patch: Partial<TimedItem>): TimedItem => ({
  key: "x",
  day: "2026-11-18",
  start: 600,
  end: 660,
  times: "10:00–11:00",
  title: "Mathe",
  short: "Mathe",
  word: "",
  place: null,
  room: null,
  group: null,
  states: [],
  struck: false,
  kind: "exam",
  unsure: false,
  ...patch,
});
const { text, muted, card, onAccent, border, faint } = PALETTES.obsidianLight;
const lines = (one: TimedItem, size: { width: number; height: number }) =>
  renderUi(
    <TimeBlock
      item={one}
      colours={{ line: faint, fill: one.struck ? card : "#aa0000", frame: border, text, muted }}
      top={0}
      left={0}
      {...size}
    />,
  )
    .findAllByType("Text")
    .map((node) => ({
      said: cleanText(textOf(node)),
      colour: node.style.color,
      lines: node.props.numberOfLines,
      least: node.props.minimumFontScale,
      tall: node.style.lineHeight,
    }));

it("an exam ticked off says so in a colour that shows on its card, wide and narrow", () => {
  const states = [{ label: "erledigt", tone: "good" as const }];
  for (const width of [90, 300]) {
    const at = (struck: boolean) =>
      lines(item({ states, struck }), { width, height: 80 }).find((line) => line.said === "erledigt")?.colour;
    expect(at(false)).toBe(onAccent);
    expect(at(true)).not.toBe(onAccent);
  }
});

it("a wide block whose title takes two lines leaves out the time it has no room for", () => {
  const long = item({ title: "Einführung in die Volkswirtschaftslehre und Statistik" });
  const size = { width: 200, height: 2 * 19 + 8 + 4 };
  expect(lines(long, size).map((line) => [line.said, line.lines])).toEqual([[long.title, 2]]);
  expect(lines(item({}), size).map((line) => line.said)).toEqual(["Mathe", "10:00–11:00"]);
});

it("a block as low as one line has its name alone, in letters that stand in it, wide and narrow", () => {
  for (const width of [90, 300]) {
    const shown = lines(item({}), { width, height: 18 });
    expect(shown).toMatchObject([{ said: "Mathe", lines: 1 }]);
    expect(shown[0]?.tall).toBeLessThanOrEqual(18 - 2);
  }
});

it("half a day's column on an iPad says the whole unofficial time in the two lines it has left", () => {
  const states = [{ label: "inoffiziell: ab 14:30", tone: "info" as const }];
  const state = (height: number) => lines(item({ states, short: "B180" }), { width: 50, height })[1];
  expect(state(56)).toMatchObject({ said: "inoff.: 14:30", lines: 2 });
  expect(state(90)).toMatchObject({ said: "inoff.: ab 14:30", lines: 3 });
});

it("four at once on an iPhone keep both times by a smaller letter; narrower, a column says when it starts, never half a time", () => {
  const times = (width: number) => lines(item({}), { width, height: 80 })[1];
  expect(times(84)).toMatchObject({ said: "10:00–11:00", least: SHRINK });
  expect(times(76)?.said).toBe("ab 10:00");
});
