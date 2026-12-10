import { describe, expect, it } from "vitest";
import type { StudyData } from "../study/data";
import { calendar, catalog, exam, profile, state } from "../study/testFixtures";
import type { ModuleState } from "../study/plan/status";
import type { StudyEvent } from "../events/types";
import { plannedModules } from "./modules";
import type { ChapterList } from "./types";

const list = (moduleCode: string, semester = "WS 2026/27"): ChapterList => ({
  moduleCode,
  semester,
  source: "",
  provisional: false,
  pastExams: null,
  chapters: [],
});

const study = (modules: ModuleState[] = [], events: StudyEvent[] = []): StudyData => ({
  catalog,
  calendar,
  profile: profile(),
  modules,
  events,
  eventStates: [],
  courses: [],
});

const lists = [list("B110"), list("S100"), list("E210"), list("S100", "WS 2025/26")];
const planned = (data: StudyData, today = "2026-11-09") =>
  plannedModules(data, lists, today).map((m) => `${m.list.moduleCode} ${m.list.semester} ${m.exam}${m.examEstimated ? " ~" : ""}`);

describe("plannedModules", () => {
  it("regression: a new student without module states gets the plans of this semester's model-plan modules", () => {
    expect(planned(study())).toEqual(["B110 WS 2026/27 2027-01-29 ~", "S100 WS 2026/27 2027-01-29 ~"]);
  });

  it("runs to the exam date once published; without one to the main exam period, estimated", () => {
    expect(planned(study([], [exam("2027-02-06", "B110")]))).toEqual(["B110 WS 2026/27 2027-02-06", "S100 WS 2026/27 2027-01-29 ~"]);
    expect(planned(study([], [exam("2027-02-06", "B110", { estimated: true })]))[0]).toBe("B110 WS 2026/27 2027-02-06 ~");
  });

  it("follows the student's modules: done, moved or taken in this semester", () => {
    const modules = [
      state("B110", { status: "passed", grade: 2.0 }),
      state("S100", { status: "planned", plannedSemester: "SS 2027" }),
      state("E210", { status: "running" }),
    ];
    expect(planned(study(modules))).toEqual(["E210 WS 2026/27 2027-01-29 ~"]);
  });

  it("includes a module of the student's Alma timetable, even without a status", () => {
    const timetable = { series: [{ id: "alma:E210", source: "alma" as const, moduleCode: "E210", kind: "lecture" as const, title: "E210", semester: "WS 2026/27" }] };
    expect(plannedModules(study(), lists, "2026-11-09", timetable).map((m) => m.list.moduleCode)).toEqual(["B110", "S100", "E210"]);
  });

  it("has no plan once the exam is over", () => {
    expect(planned(study([], [exam("2027-02-06", "B110")]), "2027-02-07")).toEqual([]);
  });
});
