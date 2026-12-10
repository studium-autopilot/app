import { describe, expect, it } from "vitest";
import type { CourseSeries } from "../events/types";
import { trackRules } from "../study/rules/track";
import { studyTimeline } from "../study/semester/studySemesters";
import { calendar, catalog, profile, state } from "../study/testFixtures";
import { isRelevantSeries } from "./relevantSeries";

const TODAY = "2026-11-09";
const series = (moduleCode: string, extra: Partial<CourseSeries> = {}): CourseSeries => ({
  id: `central:${moduleCode}`,
  source: "central",
  moduleCode,
  kind: "lecture",
  title: moduleCode,
  semester: "WS 2026/27",
  ...extra,
});
const data = (modules = [state("B110")], who = profile()) => ({
  catalog,
  profile: who,
  modules,
  timeline: studyTimeline(who, calendar, TODAY, trackRules(catalog, who.track).regularStudySemesters),
});

describe("isRelevantSeries", () => {
  it.each([
    ["a first-semester module in its semester", series("B110"), data(), true],
    ["a second-semester module", series("B200"), data(), false],
    ["the same module in another semester", series("B110", { semester: "SS 2027" }), data(), false],
    ["a passed module", series("B110"), data([state("B110", { status: "passed" })]), false],
    ["a later module the student registered for", series("B200"), data([state("B200", { status: "registered" })]), true],
    ["a later module scheduled now", series("B200"), data([state("B200", { status: "planned", plannedSemester: "WS 2026/27" })]), true],
    ["a focus-area module not chosen", series("B350"), data(), false],
    ["a module outside the catalog", series("Z999"), data(), false],
    ["the student's own Alma course", series("Z999", { source: "alma" }), data(), true],
  ])("%s", (_, one, input, relevant) => {
    expect(isRelevantSeries(one, input, TODAY)).toBe(relevant);
  });
});
