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

import { PlanCard } from "./PlanCard";

const cardOf = (programme: string, studyStart: string, size: "card" | "named") => {
  const catalog = bundledCatalog(programme);
  const stored = { programme, studyStart, track: "open", leaveSemesters: [] } as const;
  study.now = { catalog, profile: profileInCatalog(catalog, stored) };
  const flow = { draft: { studyStart, track: "open" }, unanswered: false, started: true } as unknown as Flow;
  return renderUi(<PlanCard flow={flow} size={size} />).text();
};

it.each(["card", "named"] as const)("says that the plan is over to a student past it, on a %s plan", (size) => {
  const law = cardOf("stex-rechtswissenschaft-po2019", "SS 2022", size);
  expect(law).toContain("Der Musterstudienplan endet mit dem 8. Semester, du bist im 10.");
  const bsc = cardOf("ecoba-po2023", "SS 2023", size);
  expect(bsc).toContain("Der Musterstudienplan endet mit dem 6. Semester, du bist im 8.");
  expect(cardOf("ecoba-po2023", "WS 2024/25", size)).not.toContain("endet");
});
