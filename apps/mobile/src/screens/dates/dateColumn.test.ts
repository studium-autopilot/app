import { expect, it, vi } from "vitest";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { dateColumn } from "./dateColumn";

// 44 pt broke "18.01." before its last full stop on an iPhone and an iPad (simulator, 30.12.); the browser's font is narrower.
it("a day with its month has room for its last full stop, at every text size", () => {
  expect(dateColumn(1)).toBeGreaterThanOrEqual(48);
  expect(dateColumn(1)).toBeLessThanOrEqual(54);
  expect(dateColumn(2)).toBeGreaterThanOrEqual(96);
});
