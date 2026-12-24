import { bundledCatalog, studyProgress, type ModuleState, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

let study = {} as StudyData;

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../state/store", () => ({
  useSnapshotSelector: (select: (s: unknown) => unknown) => select({ study }),
}));
vi.mock("../model/modules", () => ({ useModuleColour: () => () => "#000000" }));

import { SemesterModules } from "./SemesterModules";
import { homeSemester, moduleItems, semesterGroups } from "./studyModel";

const TODAY = "2026-11-16";

const semester = (programme: Parameters<typeof bundledCatalog>[0], start: string, modules: ModuleState[] = []) => {
  study = {
    catalog: bundledCatalog(programme),
    modules,
    courses: [],
    events: [],
    calendar: { semesters: [] },
    profile: { studyStart: start, track: null, leaveSemesters: [], targetGrade: null },
  } as unknown as StudyData;
  const progress = studyProgress(study, TODAY);
  const home = homeSemester(progress)!;
  const group = semesterGroups(study, progress, moduleItems(study, progress.timeline)).find(
    (g) => g.semester === home,
  )!;
  const tree = renderUi(
    <SemesterModules study={study} semester={home} group={group} today={TODAY} onOpen={() => undefined} />,
  );
  return { group, tree };
};

describe("SemesterModules", () => {
  it("keeps a Master's many modules to choose behind one row, and the student's own open above it", () => {
    const { group, tree } = semester("msc-european-economics-po2023", "WS 2026/27", [
      { code: "B400", status: "running", plannedSemester: "WS 2026/27" },
    ]);
    expect(group.choosable.length).toBeGreaterThan(8);
    expect(cleanText(tree.text())).toMatch(new RegExp(`B400.*läuft.*${group.choosable.length} wählbare Module$`));
    expect(tree.text()).not.toContain("B402");
  });

  it("shows a few modules to choose as they are", () => {
    const { group, tree } = semester("ecoba-po2023", "WS 2025/26");
    expect(group.choosable.length).toBeGreaterThan(0);
    for (const item of group.choosable) expect(tree.text()).toContain(item.module.code);
    expect(tree.text()).not.toContain("wählbare Module");
  });
});
