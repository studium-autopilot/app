import { beforeEach, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

const given = vi.hoisted(() => ({ look: null as string | null, set: [] as string[] }));
vi.mock("../../state/store", () => ({
  useSnapshotSelector: (select: (s: unknown) => unknown) => select({ settings: { todayLook: given.look } }),
  useActions: () => ({ settings: { setTodayLook: async (look: string) => given.set.push(look) } }),
}));

import { LookTrial } from "./LookTrial";

const row = (width = 393) => renderUi(<LookTrial />, { width, height: 852 });

beforeEach(() => {
  given.look = null;
  given.set.length = 0;
});

it("offers the three designs by name, Plakat chosen at first, and the days with invented data", () => {
  const text = cleanText(row().text());
  for (const words of ["Heute (Test)", "Plakat", "Zifferblatt", "Wandtafel", "Beispieltage (Test)"])
    expect(text).toContain(words);
  const option = (name: string) =>
    row()
      .findAllByRole("tab")
      .find((tab) => textOf(tab) === name);
  const chosen = (name: string) => option(name)?.props["accessibilityState"];
  expect(chosen("Plakat")).toMatchObject({ selected: true });
  given.look = "wandtafel";
  expect(chosen("Plakat")).toMatchObject({ selected: false });
  const other = option("Zifferblatt");
  if (other) press(other);
  expect(given.set).toEqual(["zifferblatt"]);
});

it("stays away on an iPad's full width, whose Heute is another", () => {
  expect(row(1180).text()).toBe("");
});
