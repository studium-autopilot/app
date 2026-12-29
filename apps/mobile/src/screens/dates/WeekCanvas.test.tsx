import { expect, it, vi } from "vitest";
import { renderUi, type UiNode } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("./useItemColour", () => ({
  useItemColour: () => () => ({ line: "#000000", fill: "#ffffff", frame: null, text: "#000000", muted: "#555555" }),
}));

import type { TimedItem } from "./dayItems";
import type { Calendar } from "./useCalendar";
import { WeekCanvas } from "./WeekCanvas";

const MONDAY = "2026-11-16";
const item = (start: number): TimedItem => ({
  key: String(start),
  day: MONDAY,
  start,
  end: start + 60,
  times: "",
  title: `Kurs ${start / 60}`,
  short: `Kurs ${start / 60}`,
  word: "",
  place: null,
  room: null,
  group: null,
  states: [],
  struck: false,
  kind: "lecture",
  unsure: false,
});
const timed = Array.from({ length: 14 }, (_, i) => item((8 + i) * 60));
const calendar = {
  today: "2026-11-10",
  minute: 600,
  entries: [],
  itemsOn: (day: string) => ({ day, timed: day === MONDAY ? timed : [], due: [], allDay: [] }),
  phases: { phaseOn: () => null, lectureFree: () => null },
  settled: () => false,
} as unknown as Calendar;

/** Where the last course ends, how high the hours' content is, and the scroll view that shows it. */
function week(height: number) {
  const ui = renderUi(
    <WeekCanvas
      monday={MONDAY}
      calendar={calendar}
      selected={MONDAY}
      onSelect={() => undefined}
      labelOf={(day) => day}
      width={960}
      height={height}
    />,
    { width: 1366, height: 1024 },
  );
  const last = ui.findByLabel("Kurs 21, 21:00 bis 22:00").style as { top: number; height: number };
  const scroll = ui.findByType("ScrollView");
  const content = (scroll.children[0] as UiNode).style.height;
  return { end: last.top + last.height, content, scrolls: scroll.props.scrollEnabled };
}

it("a week from 8 to 22 scrolls to its last hour in a low window, and stands still where it fits", () => {
  const low = week(560);
  expect(low.scrolls).toBe(true);
  expect(low.end).toBeGreaterThan(560 - 46);
  expect(low.content).toBeGreaterThanOrEqual(low.end);
  expect(week(1000).scrolls).toBe(false);
});
