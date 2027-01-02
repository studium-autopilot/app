import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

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
import { DayTimeline } from "./DayTimeline";

const DAY = "2027-01-03";
const evening: TimedItem = {
  key: "evening",
  day: DAY,
  start: 18 * 60,
  end: 19 * 60 + 30,
  times: "18:00–19:30",
  title: "Lerngruppe",
  short: "Lerngruppe",
  word: "",
  place: null,
  room: null,
  group: null,
  states: [],
  struck: false,
  kind: "event",
  unsure: false,
};
const timeline = (items: readonly TimedItem[], today = DAY) =>
  renderUi(<DayTimeline day={DAY} items={items} today={today} minute={14 * 60 + 49} />, { width: 393 }).text();

it("a day with a lone evening date begins in the morning, and marks now before it", () => {
  const text = timeline([evening]);
  expect(text).toContain("08:00");
  expect(text).toContain("10 Std. frei");
  expect(text).toContain("14:49");
  expect(timeline([evening], "2027-01-02")).not.toContain("14:49");
});

it("a day without any date with a time has no axis", () => {
  expect(timeline([])).toBe("");
});
