import { bundledCatalog, type SemesterName } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
import type { Flow } from "./flow";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
// The stored profile has no study start yet: the first start holds it until its completion.
vi.mock("../../state/store", () => ({
  useSnapshotSelector: (read: (snapshot: unknown) => unknown) =>
    read({
      study: {
        profile: { programme: "magister-theologiae-po2015" },
        catalog: bundledCatalog("magister-theologiae-po2015"),
      },
    }),
}));

import { FolderCard } from "./StageCards";

const folders = (studyStart: SemesterName) => {
  const draft = { studyStart, track: "standard", folder: null } as unknown as Flow["draft"];
  return renderUi(<FolderCard flow={{ draft, started: true } as unknown as Flow} />).text();
};

describe("the first start's stage", () => {
  it("shows the semester of the plan that the typed start year has, before it is stored", () => {
    // In the fifth semester in WS 2026/27 (start 2024) and in the third (start 2025): modules that run every second year.
    expect(folders("WS 2024/25")).toContain("MGP 5");
    expect(folders("WS 2025/26")).toContain("MGP 5");
    expect(folders("WS 2023/24")).not.toContain("MGP 5");
  });
});
