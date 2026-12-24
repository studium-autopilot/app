import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("@expo/ui/swift-ui", async () => {
  const { hostComponent } = await import("../../ui/testing/rnMocks");
  return { Host: hostComponent("SwiftHost"), VStack: hostComponent("SwiftVStack"), Spacer: hostComponent("Spacer") };
});
vi.mock("@expo/ui/swift-ui/modifiers", () => {
  const mod = (...args: unknown[]) => args;
  return { background: mod, frame: mod, glassEffect: mod, shapes: { capsule: mod } };
});

import { BarSurface } from "./BarSurface.ios";

it("fills the bar's part in the home indicator's room too", () => {
  expect(renderUi(<BarSurface />).findByType("SwiftHost")?.props.ignoreSafeArea).toBe("all");
});
