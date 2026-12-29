import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("./useItemColour", () => ({ useItemColour: () => () => ({ line: "#000000" }) }));

import { CrowdBox } from "./CrowdBox";
import type { TimedItem } from "./dayItems";

const items = ["Mathe", "Mikro II", "Makro II"].map((title): TimedItem => ({
  key: title,
  day: "2026-11-19",
  start: 600,
  end: 630,
  times: "10:00–10:30",
  title,
  short: title,
  word: "Übung",
  place: null,
  room: null,
  group: null,
  states: [],
  struck: false,
  kind: "lecture",
  unsure: false,
}));
const box = (height: number) => renderUi(<CrowdBox items={items} top={0} height={height} width={90} />);

it("names each with a button of its own where the box is high enough", () => {
  expect(box(90).findAllByRole("button")).toHaveLength(3);
});

it("half an hour says how many, and its one button names them all", () => {
  const low = box(37);
  expect(low.text()).toBe("3 zugleich");
  expect(low.findByRole("button").props.accessibilityLabel).toBe("3 zugleich: Mathe, Mikro II, Makro II");
});
