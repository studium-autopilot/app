import { expect, it, vi } from "vitest";
import { renderUi, testEnv, type UiNode } from "../../ui/testing/renderUi";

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
const item = (start: number, length = 60): TimedItem => ({
  key: String(start),
  day: MONDAY,
  start,
  end: start + length,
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
/** Another week's Tuesday, where a test isn't about now. */
const ELSEWHEN = { today: "2026-11-10", minute: 600, freeDay: MONDAY };
const calendarOf = (monday: readonly TimedItem[], free: string | null = null, { freeDay, ...now } = ELSEWHEN) =>
  ({
    ...now,
    entries: [],
    itemsOn: (day: string) => ({ day, timed: day === MONDAY ? monday : [], due: [], allDay: [] }),
    phases: {
      phaseOn: () => null,
      lectureFree: (day: string) => (day === freeDay && free ? { kind: "lectureFree", label: free } : null),
    },
    settled: () => false,
  }) as unknown as Calendar;

const canvas = (
  items: readonly TimedItem[],
  height: number,
  fontScale = 1,
  free: string | null = null,
  now = ELSEWHEN,
) =>
  renderUi(
    <WeekCanvas
      monday={MONDAY}
      calendar={calendarOf(items, free, now)}
      selected={MONDAY}
      onSelect={() => undefined}
      labelOf={(day) => day}
      width={960}
      height={height}
    />,
    { width: 1366, height: 1024, fontScale },
  );

/** Where the last course ends, how high the hours' content is, and the scroll view that shows it. */
function week(height: number) {
  const ui = canvas(timed, height);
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

it("a quarter of an hour holds its name on a whole line, beside what comes right after it", () => {
  for (const fontScale of [1, 1.6]) {
    const blocks = canvas([item(600, 15), item(615, 15), item(660)], 560, fontScale)
      .findAllByRole("button")
      .filter((node) => String(node.props.accessibilityLabel).startsWith("Kurs"))
      .map((node) => node.style as { top: number; left: number; height: number; width: number });
    const [first, second, third] = blocks;
    if (!first || !second || !third) throw new Error("a block is missing");
    expect(first.height).toBeGreaterThanOrEqual(16 * fontScale + 2);
    expect(second.left).toBeGreaterThanOrEqual(first.left + first.width);
    expect(third.top).toBeGreaterThanOrEqual(first.top + first.height);
  }
});

const WORKDAY = ["08:00", "10:00", "12:00", "14:00", "17:00", "18:00"];

it("a week with one evening date shows the day from the morning on, and now before that date", () => {
  const ui = canvas([item(18 * 60, 90)], 620, 1, null, { ...ELSEWHEN, today: MONDAY, minute: 14 * 60 + 49 });
  for (const hour of [...WORKDAY, "19:00", "14:49"]) expect(ui.text()).toContain(hour);
  const block = ui.findByLabel("Kurs 18, 18:00 bis 19:30").style as { top: number };
  expect(block.top).toBeGreaterThan(300);
});

it("a week without any date shows the same hours, and now", () => {
  const ui = canvas([], 620, 1, "Weihnachtspause", { ...ELSEWHEN, today: MONDAY, minute: 14 * 60 + 49 });
  for (const text of [...WORKDAY, "14:49", "Weihnachtspause"]) expect(ui.text()).toContain(text);
});

it("writes a free day's name under the morning where a low window folds it", () => {
  const nameTop = (height: number) => {
    const name = canvas([item(18 * 60, 180)], height, 1, "Weihnachtspause", { ...ELSEWHEN, freeDay: "2026-11-17" })
      .findAllByType("Text")
      .find((text) => text.children.join("").replaceAll("\u00ad", "") === "Weihnachtspause");
    return (name?.style as { marginTop?: number } | undefined)?.marginTop ?? 0;
  };
  expect(nameTop(300) - nameTop(700)).toBe(24);
});

it("marks no time outside the hours it shows", () => {
  expect(canvas([], 620, 1, null, { ...ELSEWHEN, today: MONDAY, minute: 22 * 60 + 5 }).text()).not.toContain("22:05");
});

it("a day without lectures keeps its name when a date stands on it", () => {
  expect(canvas([item(600)], 560, 1, "Fronleichnam").text()).toContain("Fronleichnam");
  expect(canvas([], 560, 1, "Fronleichnam").text()).toContain("Fronleichnam");
});

it("a long press at the day's very end starts a date at 23:00, not at 24:00, which is no time", () => {
  const ui = canvas([item(1380)], 560);
  const free = ui.all().find((node) => typeof node.props.onLongPress === "function");
  if (!free) throw new Error("no free ground");
  (free.props.onLongPress as (e: unknown) => void)({ nativeEvent: { locationY: 9999 } });
  expect(testEnv.pushed).toEqual([{ pathname: "/termin-neu", params: { datum: MONDAY, um: "1380" } }]);
});
