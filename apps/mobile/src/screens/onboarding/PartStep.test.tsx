import { degreeOf } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { PartStep } from "./PartStep";

describe("PartStep", () => {
  it("renders renamed part families under both short names without duplicate React keys", () => {
    const degree = degreeOf({
      programme: "hf-politikwissenschaft-po2019",
      parts: ["hf-politikwissenschaft-po2019"],
    });
    if (!degree) throw new Error("expected composed degree");

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const tree = renderUi(<PartStep degree={degree} onPicked={vi.fn()} />);
      expect(tree.text()).toContain("English and American Studies");
      expect(tree.text()).toContain("Anglistik/Amerikanistik");
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
