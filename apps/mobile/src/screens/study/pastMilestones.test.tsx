import {
  bundledCatalog,
  studyProgress,
  type Milestone,
  type ModuleState,
  type StudyData,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { JourneyKey } from "./JourneyKey";
import { journeyView, spokenDetail } from "./journeyModel";
import { journeySteps } from "./journeySteps";
import { onePerDay } from "./milestoneDays";
import { planColumns } from "./semesterPlan";

const TODAY = "2026-11-16";
const catalog = bundledCatalog("bsc-informatik-po2021");
const thesis = Object.values(catalog.rules)[0]?.thesis ?? "";

function shown(studyStart: string, modules: ModuleState[] = []) {
  const study = {
    catalog,
    modules,
    courses: [],
    calendar: { semesters: [] },
    profile: { programme: catalog.id, studyStart, track: "open", leaveSemesters: [] },
  } as unknown as StudyData;
  const progress = studyProgress(study, TODAY);
  const view = journeyView(study, progress, TODAY, (kind) => kind);
  const key = renderUi(<JourneyKey states={view.milestones.map((m) => m.state)} extra={false} />).text();
  const markers = planColumns(study, progress, (kind) => kind).flatMap((column) => column.markers);
  return { view, key: cleanText(key), markers };
}

describe("a past milestone of a student who entered no results", () => {
  it("is not entered, never missed: on the path, in its key, for VoiceOver and over the columns", () => {
    const { view, key, markers } = shown("WS 2021/22");
    expect(view.milestones.map((m) => [m.kind, m.state])).toEqual([
      ["orientation", "unentered"],
      ["thesis", "unentered"],
      ["allExams", "unentered"],
    ]);
    for (const milestone of view.milestones) expect(spokenDetail(milestone)).toContain("nicht eingetragen");
    expect(key).toBe("nicht eingetragen");
    expect(markers.map((marker) => marker.state)).not.toContain("missed");
    expect(markers.find((marker) => marker.label === "degree")?.state).toBe("unentered");
  });

  it("stays missed where the student entered it as failed", () => {
    const { view, key } = shown("WS 2021/22", [{ code: thesis, status: "failed" }]);
    expect(view.milestones.find((m) => m.kind === "thesis")?.state).toBe("missed");
    expect(key).toContain("nicht eingetragenverpasst");
  });

  it("is still to come in the semester of the thesis, ahead of today on the path", () => {
    const { view } = shown("SS 2024");
    expect(view.milestones.find((m) => m.kind === "thesis")).toMatchObject({ state: "open", behind: false });
    const steps = journeySteps(view, TODAY).map((step) =>
      step.kind === "milestone" ? step.milestone.kind : step.kind,
    );
    expect(steps.indexOf("thesis")).toBeGreaterThan(steps.indexOf("here"));
  });

  it("keeps what two parts due on one day know: missed if one is", () => {
    const part = (index: number, more: Partial<Milestone>): Milestone => ({
      kind: "orientation",
      date: "2026-09-30",
      studySemester: 4,
      done: false,
      past: true,
      estimated: false,
      part: index,
      ...more,
    });
    expect(onePerDay([part(0, { done: true }), part(1, { late: "unentered" })])[0]?.late).toBe("unentered");
    expect(onePerDay([part(0, { late: "unentered" }), part(1, { late: "missed" })])[0]?.late).toBe("missed");
  });
});
