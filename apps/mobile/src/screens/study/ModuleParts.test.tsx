import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../state/store", () => ({
  useActions: () => ({ documents: { ownFiles: async () => [] } }),
}));

import { ModuleParts, nothingFromIlias } from "./ModuleParts";

const parts = (empty: boolean) =>
  renderUi(<ModuleParts code="B110" empty={empty} overview="Modulinfo" files="Ordner" news={0} selecting={false} />);

describe("ModuleParts", () => {
  it("opens a module without files on Überblick", () => {
    expect(parts(true).text()).toContain("Modulinfo");
  });

  it("opens a module with files on its folders, the first tab", () => {
    const page = parts(false);
    expect(page.text()).toContain("Ordner");
    expect(page.findAllByRole("tab").map((tab) => tab.props.accessibilityState)).toEqual([
      { selected: true },
      { selected: false },
    ]);
  });

  it("takes a course still being listed for the first time as unknown, not as empty", () => {
    expect(nothingFromIlias({ order: [], folder: { pending: true } }, false)).toBe(false);
    expect(nothingFromIlias({ order: [], folder: { pending: false } }, false)).toBe(true);
    expect(nothingFromIlias(null, false)).toBe(true);
  });
});
