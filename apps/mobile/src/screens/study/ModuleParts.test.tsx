import { describe, expect, it, vi } from "vitest";
import { press, renderUi } from "../../ui/testing/renderUi";

const setModulePart = vi.fn();
let modulePart = "files";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../state/store", () => ({
  useSnapshotSelector: (select: (s: unknown) => unknown) => select({ settings: { modulePart } }),
  useActions: () => ({ settings: { setModulePart }, documents: { ownFiles: async () => [] } }),
}));

import { ModuleParts, nothingFromIlias } from "./ModuleParts";

const parts = (empty: boolean) =>
  renderUi(<ModuleParts code="B110" empty={empty} overview="Modulinfo" files="Ordner" news={0} selecting={false} />);

describe("ModuleParts", () => {
  it("opens a module without files on Überblick and leaves the remembered part alone", () => {
    modulePart = "files";
    setModulePart.mockClear();
    expect(parts(true).text()).toContain("Modulinfo");
    expect(setModulePart).not.toHaveBeenCalled();
  });

  it("opens a module with files on the part used last", () => {
    modulePart = "files";
    expect(parts(false).text()).toContain("Ordner");
    modulePart = "overview";
    expect(parts(false).text()).toContain("Modulinfo");
  });

  it("takes a course still being listed for the first time as unknown, not as empty", () => {
    expect(nothingFromIlias({ order: [], folder: { pending: true } }, false)).toBe(false);
    expect(nothingFromIlias({ order: [], folder: { pending: false } }, false)).toBe(true);
    expect(nothingFromIlias(null, false)).toBe(true);
  });

  it("remembers the part the student picks", () => {
    setModulePart.mockClear();
    press(parts(true).findAllByRole("tab")[1]!);
    expect(setModulePart).toHaveBeenCalledWith("files");
  });
});
