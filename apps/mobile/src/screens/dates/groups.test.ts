import type { CourseSeries } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { myGroupLabel } from "./groups";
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
