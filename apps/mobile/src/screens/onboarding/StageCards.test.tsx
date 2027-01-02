/** Android's folder in the first start, for a programme whose plan hangs on the study start: nobody is asked for a track there. */
import { bundledCatalog, profileInCatalog } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
import type { Flow } from "./flow";

const study = vi.hoisted(() => ({ now: {} as unknown }));
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useSnapshotSelector: (read: (snapshot: unknown) => unknown) => read({ study: study.now }),
}));

import { FolderCard } from "./StageCards";

it.each(["WS 2026/27", "SS 2026"])(
  "shows a law student's first modules as folders, for a start in %s",
  (studyStart) => {
    const catalog = bundledCatalog("stex-rechtswissenschaft-po2019");
    const stored = { programme: catalog.id, studyStart: "WS 2026/27", track: "open", leaveSemesters: [] } as const;
    study.now = { catalog, profile: profileInCatalog(catalog, stored) };
    const flow = { draft: { studyStart, track: "open", folder: "Dokumente" } } as unknown as Flow;
    const text = renderUi(<FolderCard flow={flow} />).text();
    expect(text).toContain("Studium Autopilot");
    const first = catalog.modules.filter((module) => text.includes(`${module.code} `)).length;
    expect(first).toBeGreaterThanOrEqual(2);
  },
);
