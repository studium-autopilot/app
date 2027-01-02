import { expect, it, vi } from "vitest";
import { renderUi } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { HeatmapWeekdays } from "./DayHeatmap";

/** A phone's cells, and the space between two. */
const CELL = 11;
const GAP = 3;

it.each([1, 1.6, 3.1])("gives each weekday its whole line at text size %s, clear of the next", (fontScale) => {
  const days = renderUi(<HeatmapWeekdays cell={CELL} width={35} />, { width: 393, fontScale })
    .all()
    .filter((node) => node.style.lineHeight !== undefined);
  expect(days.map((node) => node.children.join(""))).toEqual(["Mo", "Mi", "Fr"]);
  for (const { style } of days) {
    const [height, top] = [Number(style.height), Number(style.top)];
    expect(height).toBeGreaterThanOrEqual(Number(style.lineHeight) * Math.min(fontScale, 1.6));
    expect(top + height / 2).toBe(CELL / 2);
    expect(height).toBeLessThanOrEqual(2 * (CELL + GAP));
  }
});
