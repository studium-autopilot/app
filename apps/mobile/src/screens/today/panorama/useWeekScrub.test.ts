import { expect, it, vi } from "vitest";

vi.mock("react-native", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("expo-haptics", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("../../../ui/charts", () => ({ useScrub: () => null }));

import { stepOf } from "./useWeekScrub";

it("takes the arrow keys as a slider does, and leaves every other key to the page", () => {
  expect(["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].map(stepOf)).toEqual([1, 1, -1, -1]);
  expect(["Tab", "Enter", "PageDown", "a"].map(stepOf)).toEqual([0, 0, 0, 0]);
});
