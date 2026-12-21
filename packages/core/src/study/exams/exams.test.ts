import { describe, expect, it } from "vitest";
import type { EventState, StudyEvent } from "../../events/types";
import type { ModuleState } from "../plan/status";
import { event, eventState, exam, state, studyData } from "../testFixtures";
import { allExams, doneInEarlierSemester, examOf, examSemester, upcomingExams } from "./exams";

const EVENTS: StudyEvent[] = [
  exam("2027-02-06", "X100", { id: "central:x100", startMinute: 600 }),
  exam("2027-02-06", "X100", { id: "central:x100-zt3", title: "Zwischentest 3 X100", interimTest: true }),
  event({ id: "central:phase", start: "2027-01-29", end: "2027-02-13", title: "Klausurphase", category: "exam" }),
  exam("2027-04-01", "X100", { id: "central:x100-resit", title: "Nachholklausur X100", resit: true }),
  exam("2027-01-30", "X200", { id: "central:x200" }),
  exam("2027-02-10", "X300", { id: "central:x300", cancelled: true }),
  exam("2027-02-12", "X400", { id: "own:x400", source: "own" }),
];
const TAKEN: StudyEvent[] = ["X100", "X200", "X300", "X500"].map((code) =>
  event({
    id: `central:enrollment/${code}`,
    start: "2026-10-01",
    title: code,
    category: "deadline",
    moduleCode: code,
    registration: { kind: "course", from: "2026-10-01", until: "2026-10-20" },
    course: { semester: "WS 2026/27", kind: "lecture" },
  }),
);
const data = (
  events = EVENTS,
  modules: ModuleState[] = [state("X200", { status: "recognised" })],
  eventStates: EventState[] = [],
) => studyData({ events, modules, eventStates, courseWindows: TAKEN });
const days = (exams: { date: string; moduleCode?: string; interimTest: boolean }[]) =>
  exams.map((e) => `${e.date} ${e.moduleCode ?? "-"}${e.interimTest ? " zt" : ""}`);

describe("exams", () => {
  it("deduplicates central vs own, keeps interim tests separate, skips cancelled/hidden, and includes all exams on the last day", () => {
    const own = exam("2027-02-06", "X100", { id: "own:copy", source: "own" });
    expect(days(allExams(data([own, ...EVENTS]), "2026-10-18"))).toEqual([
      "2027-01-30 X200",
      "2027-02-06 X100 zt",
      "2027-02-06 X100",
      "2027-02-12 X400",
      "2027-04-01 X100",
    ]);
    const second = exam("2027-02-06", "X500", { id: "central:x500" });
    expect(days(upcomingExams(data([...EVENTS, second]), "2026-10-18", 1))).toEqual([
      "2027-02-06 X500",
      "2027-02-06 X100",
    ]);
  });

  it("follows chosen resit sitting, adds resit after fail, and maps winter resits in April to winter semester", () => {
    const resit = data(EVENTS, [state("X100", { status: "registered", examSitting: "resit" })]);
    expect(examOf(resit, "2026-10-18", "X100")?.date).toBe("2027-04-01");
    expect(examOf(data(EVENTS, [state("X100", { status: "failed" })]), "2027-02-20", "X100")?.date).toBe("2027-04-01");
    const list = allExams(data(), "2026-10-18");
    const resitExam = list.find((e) => e.event.id === "central:x100-resit")!;
    expect(examSemester(resitExam, data().calendar)).toBe("WS 2026/27");
  });

  it("recognises another cohort's exam when passed in an earlier semester, but never hides retakes or student-ticked exams", () => {
    const main = allExams(data(), "2026-10-18").find((e) => e.event.id === "central:x100")!;
    expect(
      doneInEarlierSemester(
        main,
        data(EVENTS, [state("X100", { status: "passed", grade: 2.3, plannedSemester: "SS 2026" })]),
      ),
    ).toBe(true);
    expect(
      doneInEarlierSemester(
        main,
        data(EVENTS, [state("X100", { status: "passed", grade: 2.3, plannedSemester: "SS 2026", attempt: 2 })]),
      ),
    ).toBe(false);
    expect(
      doneInEarlierSemester(
        main,
        data(
          EVENTS,
          [state("X100", { status: "passed", grade: 2.3, plannedSemester: "SS 2026" })],
          [eventState("central:x100", { done: true })],
        ),
      ),
    ).toBe(false);
  });
});
