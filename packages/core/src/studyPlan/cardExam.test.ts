import { describe, expect, it } from "vitest";
import { publishedCalendar } from "../study/semester/calendar";
import { exam, state, studyData } from "../study/testFixtures";
import { cardExam } from "./cardExam";

const TODAY = "2026-11-10";
const MODULE = "B110";
const NOW = new Set([MODULE]);
const calendar = publishedCalendar();
const study = (modules: Parameters<typeof state>[1], events: ReturnType<typeof exam>[] = []) =>
  studyData({ calendar, modules: [state(MODULE, modules)], events });

describe("cardExam", () => {
  it("is the module's next open exam", () => {
    const data = study({ status: "running" }, [exam("2027-02-06", MODULE)]);
    expect(cardExam(data, MODULE, TODAY, NOW)).toEqual({ over: false, date: "2027-02-06", estimated: false });
  });

  it("falls back to the exam period, estimated, only for a module of this semester", () => {
    const data = study({ status: "running" });
    expect(cardExam(data, MODULE, TODAY, NOW)).toMatchObject({ over: false, estimated: true });
    expect(cardExam(data, MODULE, TODAY, new Set())).toBeNull();
  });

  it("is over once written or passed; a failed one waits for the next date", () => {
    const written = [exam("2026-11-03", MODULE)];
    expect(cardExam(study({ status: "running" }, written), MODULE, TODAY, NOW)).toEqual({
      over: true,
      date: "2026-11-03",
    });
    expect(cardExam(study({ status: "recognised" }), MODULE, TODAY, NOW)).toEqual({ over: true, date: null });
    expect(cardExam(study({ status: "failed" }, written), MODULE, TODAY, new Set())).toBeNull();
  });

  it("is none for a module planned for a later semester, whose exam now is another cohort's", () => {
    const data = study({ status: "planned", plannedSemester: "WS 2027/28" }, [exam("2027-02-06", MODULE)]);
    expect(cardExam(data, MODULE, TODAY, new Set())).toBeNull();
  });
});
