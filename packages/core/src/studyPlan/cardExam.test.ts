import { describe, expect, it } from "vitest";
import { publishedCalendar } from "../study/semester/calendar";
import { catalogWith, eventState, exam, focusModule, state, studyData } from "../study/testFixtures";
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

  it("estimates none for a module that ends in a Hausarbeit, and takes a published date all the same", () => {
    const found = (assessment: string, events: ReturnType<typeof exam>[] = []) =>
      cardExam(
        studyData({
          calendar,
          catalog: catalogWith(focusModule("X900", [], 6, { assessment })),
          modules: [state("X900", { status: "running" })],
          events,
        }),
        "X900",
        TODAY,
        new Set(["X900"]),
      );
    expect(found("Hausarbeit")).toBeNull();
    expect(found("Klausur")).toMatchObject({ over: false, estimated: true });
    expect(found("Hausarbeit", [exam("2027-02-06", "X900")])).toMatchObject({ date: "2027-02-06", estimated: false });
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

  it("is over on its own day once the module is passed", () => {
    const today = [exam(TODAY, MODULE)];
    expect(cardExam(study({ status: "passed" }, today), MODULE, TODAY, NOW)).toEqual({ over: true, date: TODAY });
    expect(cardExam(study({ status: "running" }, today), MODULE, TODAY, NOW)).toMatchObject({ over: false });
  });

  it("isn't over because an estimated day went by", () => {
    const guessed = [exam("2026-11-09", MODULE, { estimated: true })];
    expect(cardExam(study({ status: "running" }, guessed), MODULE, TODAY, NOW)).toBeNull();
    expect(cardExam(study({ status: "passed" }, guessed), MODULE, TODAY, NOW)).toEqual({ over: true, date: null });
  });

  it("is over once the student ticked it, also on an estimated day, and no longer ahead when ticked before", () => {
    const ticked = (start: string) => {
      const event = exam(start, MODULE, { estimated: true });
      return { ...study({ status: "running" }, [event]), eventStates: [eventState(event.id, { done: true })] };
    };
    expect(cardExam(ticked("2026-11-09"), MODULE, TODAY, NOW)).toEqual({ over: true, date: "2026-11-09" });
    expect(cardExam(ticked("2026-11-12"), MODULE, TODAY, NOW)).toBeNull();
  });

  it("is none for a module planned for a later semester, whose exam now is another cohort's", () => {
    const data = study({ status: "planned", plannedSemester: "WS 2027/28" }, [exam("2027-02-06", MODULE)]);
    expect(cardExam(data, MODULE, TODAY, new Set())).toBeNull();
  });
});
