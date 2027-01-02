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

const partsOf = (programme: string, track: string) => {
  const study = {
    catalog: bundledCatalog(programme),
    modules: [],
    courses: [],
    calendar: { semesters: [] },
    profile: { studyStart: "WS 2025/26", track, leaveSemesters: [] },
  } as unknown as StudyData;
  const { catalog, modules, courses, profile } = study;
  return renderUi(
    <PartsList
      study={study}
      ects={ectsSummary(study, "2026-11-16")}
      plan={planCheck(catalog, modules, courses, profile.track)}
      items={moduleItems(study, timelineOf(study, "2026-11-16"))}
      onOpen={() => undefined}
    />,
  );
};
const wrapping = (tree: ReturnType<typeof partsOf>) => tree.all().filter((node) => node.style.flexWrap === "wrap");

it("keeps a part's arrow out of the line that wraps, so it never stands alone under a long name", () => {
  const tree = partsOf("ecoba-po2023", "economics");
  const holds = (node: UiNode, type: string): boolean =>
    node.children.some((child) => typeof child !== "string" && (child.type === type || holds(child, type)));
  const lines = wrapping(tree);
  expect(lines.map((line) => cleanText(textOf(line))).join()).toContain("Schlüsselqualifikationen");
  expect(tree.findAllByType("Icon").length).toBeGreaterThan(0);
  for (const line of lines) expect(holds(line, "Icon")).toBe(false);
});

// A row's only child that grows and shrinks is laid out from a width of 0 (Yoga), so the numbers never moved below it.
it.each([
  ["ecoba-po2023", "economics"],
  ["stex-rechtswissenschaft-po2019", "winter"],
])("lets the numbers of %s go below a part's name, which large text broke into single letters beside them", (...of) => {
  const lines = wrapping(partsOf(...of));
  expect(lines.length).toBeGreaterThan(3);
  for (const line of lines) {
    const shrinks = line.children.map((child) => typeof child !== "string" && child.style.flexShrink);
    expect(shrinks).toEqual([1, 1]);
  }
});
