import { bundledCatalog, ectsSummary, planCheck, type StudyData } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import { cleanText, renderUi, textOf, type UiNode } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { PartsList } from "./PartsList";
import { moduleItems, timelineOf } from "./studyModel";

it("keeps a part's arrow out of the line that wraps, so it never stands alone under a long name", () => {
  const study = {
    catalog: bundledCatalog("ecoba-po2023"),
    modules: [],
    courses: [],
    calendar: { semesters: [] },
    profile: { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [] },
  } as unknown as StudyData;
  const { catalog, modules, courses, profile } = study;
  const tree = renderUi(
    <PartsList
      study={study}
      ects={ectsSummary(study, "2026-11-16")}
      plan={planCheck(catalog, modules, courses, profile.track)}
      items={moduleItems(study, timelineOf(study, "2026-11-16"))}
      onOpen={() => undefined}
    />,
  );
  const holds = (node: UiNode, type: string): boolean =>
    node.children.some((child) => typeof child !== "string" && (child.type === type || holds(child, type)));
  const lines = tree.all().filter((node) => node.style.flexWrap === "wrap");
  expect(lines.map((line) => cleanText(textOf(line))).join()).toContain("Schlüsselqualifikationen");
  expect(tree.findAllByType("Icon").length).toBeGreaterThan(0);
  for (const line of lines) expect(holds(line, "Icon")).toBe(false);
});
