import { expect, it, vi } from "vitest";
import { renderUi, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { PlanChart } from "./PlanChart";

it.each([1, 1.35, 1.6])("gives the semesters' numbers a row their text fits at text size %s", (fontScale) => {
  const plan = [1, 2, 3].map((n) => ({ n, blocks: [] }));
  const tree = renderUi(<PlanChart plan={plan} id="a" now={null} height={200} names={false} />, { fontScale });
  const rows = tree.all().filter((node) => node.type === "View" && /^\d\.$/.test(textOf(node)) && node.style.height);
  expect(rows.map(textOf)).toEqual(["1.", "2.", "3."]);
  // The line of the numbers' text, 16 at the standard size.
  for (const row of rows) expect(row.style.height).toBeGreaterThanOrEqual(16 * fontScale);
});
