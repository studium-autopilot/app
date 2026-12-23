import { bundledCatalog, studyProgress, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, textOf, type UiNode } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { Label } from "./JourneyMarks";
import { Journey } from "./JourneyPath";
import { journeyView } from "./journeyModel";
import { journeySteps } from "./journeySteps";

const TODAY = "2026-11-16";
const study = {
  catalog: bundledCatalog("ecoba-po2023"),
  modules: ["B110", "E101", "S110", "B130"].map((code) => ({
    code,
    status: "passed",
    grade: 2,
    plannedSemester: "WS 2025/26",
  })),
  courses: [],
  calendar: { semesters: [] },
  profile: { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [] },
} as unknown as StudyData;
const view = journeyView(study, studyProgress(study, TODAY), TODAY, (kind) => kind);

describe("the Studienreise at the accessibility text sizes", () => {
  it("stands in one column in the order of time, today between what is done and what is to come", () => {
    const steps = journeySteps(view, TODAY);
    const here = steps.findIndex((step) => step.kind === "here");
    expect(steps.at(-1)?.kind).toBe("goal");
    expect(steps.filter((step) => step.kind === "station").map((step) => step.key)).toEqual(
      view.stations.map((station) => station.key),
    );
    for (const [index, step] of steps.entries()) {
      if (step.kind === "milestone") expect(index < here, step.key).toBe(step.milestone.behind);
      if (step.kind === "station") expect(index < here, step.key).toBe(step.station.start <= TODAY);
      expect(step.walkedTo).toBe(index <= here);
    }
    // One reached this very day is done, so it stands before today's marker.
    const today = view.milestones.map((milestone) => ({ ...milestone, at: TODAY, behind: true }));
    const kinds = journeySteps({ ...view, milestones: today }, TODAY).map((step) => step.kind);
    expect(kinds.lastIndexOf("milestone")).toBeLessThan(kinds.indexOf("here"));
  });

  it("lays every name out beside its mark, none placed over another, and a tap selects the semester", () => {
    const chosen: string[] = [];
    const tree = renderUi(<Journey view={view} today={TODAY} selected={null} onSelect={(key) => chosen.push(key)} />, {
      fontScale: 2,
    });
    const absolute = (node: UiNode): boolean =>
      (node.style.position === "absolute" && /[^\d–]/.test(cleanText(textOf(node)))) ||
      node.children.some((child) => typeof child !== "string" && absolute(child));
    const text = tree.text();
    for (const station of view.stations) expect(text).toContain(station.lines.join(""));
    for (const milestone of view.milestones) expect(text).toContain(milestone.title);
    // The number in a ring is the only text on a layer of its own.
    expect(tree.roots.some(absolute)).toBe(false);
    press(tree.findByLabel(view.stations[1]!.accessibilityLabel));
    expect(chosen).toEqual([view.stations[1]!.key]);
  });
});

describe("a name on the Studienreise", () => {
  it("has room for figures wider than the estimate, so the degree's date isn't cut", () => {
    // Inter's figures at 12 pt take 7.7 pt each, its points 3.5: "30.09.29" is 53.2 pt wide where the estimate said 53.
    const box = { left: 100, top: 0, width: 53, height: 32 };
    const tree = renderUi(<Label box={box} lines={["B.Sc.", "30.09.29"]} tone="text" />);
    const { left, width } = tree.roots[0]!.style as { left: number; width: number };
    expect(width).toBeGreaterThan(60);
    expect(left + width / 2).toBe(box.left + box.width / 2);
  });
});
