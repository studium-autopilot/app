import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => false }));

import { StorageRow } from "./StorageRow";

const row = (locked: boolean) =>
  renderUi(<StorageRow value="icloud" locked={locked} onChange={() => undefined} />).findAllByType("Pressable");

it("takes no other place while the sign-in runs, whose first download goes where the row says", () => {
  expect(row(false).some((node) => node.props.onPress && !node.props.disabled)).toBe(true);
  expect(row(true).some((node) => node.props.onPress && !node.props.disabled)).toBe(false);
});
