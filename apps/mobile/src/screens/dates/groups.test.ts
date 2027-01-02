import type { CourseGroups, CourseSeries, GroupOffer } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { groupFixed, groupIntro, groupPills, myGroupLabel } from "./groups";
import { examWindow } from "./testing/registrationStudy";

const SEMESTER = "WS 2026/27";
const series = (group: string, more: Partial<CourseSeries> = {}): CourseSeries =>
  ({
    id: group,
    moduleCode: "B180",
    semester: SEMESTER,
    kind: "tutorial",
    source: "alma",
    group,
    ...more,
  }) as CourseSeries;
const window = (more = {}) =>
  examWindow("b180", "2026-11-09", "2026-11-30", { registration: {}, moduleCode: "B180", ...more });

describe("the student's group on a registration's row", () => {
  it("is their group of the kind of course the window is for, not one Alma cancelled nor an exam's", () => {
    const course = { course: { kind: "tutorial" } };
    expect(myGroupLabel([series("2")], SEMESTER, window(course))).toBe("Gruppe 2");
    expect(myGroupLabel([series("3", { kind: "exercise" })], SEMESTER, window(course))).toBeNull();
    expect(myGroupLabel([series("3", { kind: "exercise" })], SEMESTER, window())).toBe("Gruppe 3");
    expect(myGroupLabel([series("2", { cancelled: true })], SEMESTER, window(course))).toBeNull();
    // B321 has two courses of one kind.
    const enrolls = (title: string) => window({ ...course, enrollsIn: { semester: SEMESTER, title } });
    expect(myGroupLabel([series("2", { title: "Kurs A" })], SEMESTER, enrolls("Kurs A"))).toBe("Gruppe 2");
    expect(myGroupLabel([series("2", { title: "Kurs A" })], SEMESTER, enrolls("Kurs B"))).toBeNull();
    // Alma's own title has the module's code and the group around the course's.
    expect(myGroupLabel([series("2", { title: "B180 Kurs A (Gruppe 2)" })], SEMESTER, enrolls("Kurs A"))).toBe(
      "Gruppe 2",
    );
    expect(myGroupLabel([series("2")], SEMESTER, window({ registration: { kind: "exam" } }))).toBeNull();
  });
});

describe("a group ILIAS names only as a guess", () => {
  const offer = (seriesId: string): GroupOffer => ({
    seriesId,
    moduleCode: "B180",
    kind: "tutorial",
    semester: SEMESTER,
    weekday: 2,
    startMinute: 615,
    endMinute: 705,
  });
  const offers = [offer("a"), offer("b")];
  const course = (more: Partial<CourseGroups>): CourseGroups => ({
    key: "k",
    semester: SEMESTER,
    moduleCode: "B180",
    kind: "tutorial",
    offers,
    mine: null,
    candidates: ["a"],
    declined: false,
    parallel: true,
    ...more,
  });
  const labels = (one: CourseGroups) => offers.map((of) => groupPills(one, of).map(({ label }) => label));

  it("is marked as a maybe, and the student picks", () => {
    expect(groupFixed(course({}))).toBe(false);
    expect(groupIntro(course({}))).toContain("könnte es die markierte Gruppe sein");
    expect(labels(course({}))).toEqual([["vielleicht diese"], []]);
    expect(labels(course({ candidates: ["a", "b"] }))).toEqual([["eine von diesen"], ["eine von diesen"]]);
  });

  it("isn't marked where ILIAS names another for sure, which the student can still correct", () => {
    const sure = course({ mine: { seriesId: "b", via: "ilias" }, ilias: "b" });
    expect(labels(sure)).toEqual([[], ["laut ILIAS"]]);
    expect(groupFixed(sure)).toBe(false);
    expect(groupIntro(sure)).toContain("Stimmt das nicht, wähle deine Gruppe");
    const corrected = course({ mine: { seriesId: "a", via: "choice" }, ilias: "b", candidates: [] });
    expect(labels(corrected)).toEqual([[], ["laut ILIAS"]]);
    expect(groupIntro(corrected)).toContain("statt der aus ILIAS");
    expect(groupFixed(course({ mine: { seriesId: "alma", via: "alma" } }))).toBe(true);
  });
});
