/**
 * The real-size demo's student (docs/demo.md › Real size): the demo student, but taking S110 this semester instead of having
 * passed it, in tutorial group 5 of the central timetable. No chapter of it is ticked, so its plan is behind.
 */
import type { DemoDay } from "../dates";
import type { DemoUserData } from "../student/userData";

export function largeUserData(data: DemoUserData, day: DemoDay): DemoUserData {
  return {
    ...data,
    moduleStates: data.moduleStates.map((state) =>
      state.code === "S110" ? { code: "S110", status: "running", plannedSemester: day.winter } : state,
    ),
    groupChoices: [
      ...data.groupChoices,
      { course: "WS 2026/27|S110|tutorial", seriesId: "central:ws-2026-27-s110-tutorium-2c44bba3" },
    ],
  };
}
