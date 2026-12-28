import { beforeAll, describe, expect, it } from "vitest";
import { callTool, demoSnapshotAt, errorOf, recordOf, testHandler, type ToolCall } from "../testing";

let call: (name: string, args?: unknown) => Promise<ToolCall>;
beforeAll(async () => {
  const { handle } = await testHandler();
  call = (name, args) => callTool(handle, name, args);
});

const value = (result: ToolCall) => {
  if (result.isError) throw new Error(result.content[0]?.text);
  return result.structuredContent as Record<string, unknown>;
};

describe("arguments", () => {
  it("refuses an unknown argument by name and lists the accepted ones, instead of answering without the filter", async () => {
    expect(errorOf(await call("overview", { day: 3 }))).toEqual({
      code: "invalid_argument",
      message: 'Unknown argument "day".',
      hint: "Accepted arguments: days.",
    });
    expect(errorOf(await call("dates", { modul: "B110", typ: "exam" })).message).toBe(
      'Unknown arguments "modul", "typ".',
    );
  });

  it("clamps a number past its range and says so", async () => {
    const result = value(await call("overview", { days: 999 }));
    expect(result.clamped).toBe(true);
    expect(result.days).toHaveLength(21);
    expect(value(await call("timetable", { days: 0 })).clamped).toBe(true);
    expect(value(await call("overview", { days: 3 })).clamped).toBeUndefined();
  });

  it("reads null as left out, numbers and booleans sent as text, and arguments sent as JSON text", async () => {
    const plain = value(await call("timetable", {}));
    expect(value(await call("timetable", { from: null, days: null, module: null, changes_only: null }))).toEqual(plain);
    expect(value(await call("overview", { days: "3" })).days).toHaveLength(3);
    expect(value(await call("timetable", { changes_only: "true" })).lessons).toBeUndefined();
    expect(value(await call("overview", '{"days": 2}')).days).toHaveLength(2);
    expect(value(await call("overview", null)).days).toHaveLength(7);
  });

  it("finds a module by any spelling of its code, by part of its name, or several at once", async () => {
    expect(
      (value(await call("study_progress", { module: "b 110" })).modules as { code: string }[]).map((m) => m.code),
    ).toEqual(["B110"]);
    expect(
      (value(await call("study_progress", { module: "jahresabschluss" })).modules as { code: string }[]).map(
        (m) => m.code,
      ),
    ).toEqual(["B180"]);
    const lessons = value(await call("timetable", { module: "S100, e230", days: 7 })).lessons as { module: string }[];
    expect(new Set(lessons.map((l) => l.module))).toEqual(new Set(["S100", "E230"]));
  });

  it("finds a module named in English by the German short word students use, beside the German one", async () => {
    // "Mikro" found only E170 Mikroökonomik I (passed), so the week of E210 Microeconomics II came back empty.
    const lessons = value(await call("timetable", { module: "Mikro", days: 7 })).lessons as { module: string }[];
    expect(new Set(lessons.map((l) => l.module))).toEqual(new Set(["E210"]));
    const modules = (value(await call("study_progress", { module: "Makro" })).modules as { code: string }[]).map(
      (m) => m.code,
    );
    expect(modules).toEqual(expect.arrayContaining(["E130", "E230"]));
  });

  it("names the closest modules for a module the catalog doesn't have", async () => {
    const error = errorOf(await call("dates", { module: "B111" }));
    expect(error.code).toBe("unknown_module");
    expect(error.message).toBe('No module "B111" in the student\'s catalog.');
    expect(error.hint).toMatch(/^Did you mean B110 \(Einführung in die Betriebswirtschaftslehre\)/);
    expect(error.hint.split("), ").length).toBeLessThanOrEqual(5);
  });

  it("refuses a date it can't read and a value of the wrong kind, saying what it takes", async () => {
    expect(errorOf(await call("timetable", { from: "17.11.2026" }))).toEqual({
      code: "invalid_argument",
      message: 'from "17.11.2026" is not a date.',
      hint: "Use YYYY-MM-DD (e.g. 2026-11-17), today or tomorrow.",
    });
    expect(errorOf(await call("timetable", { changes_only: "maybe" })).message).toBe(
      "changes_only must be true or false.",
    );
    expect(errorOf(await call("overview", { days: 2.5 })).message).toBe("days must be a whole number from 1 to 21.");
    expect(errorOf(await call("dates", { kind: "klausur" })).hint).toBe(
      "Use one of: all, deadline, exam, registration, event.",
    );
    expect(errorOf(await call("overview", "[1]")).message).toBe("Arguments must be an object.");
  });

  it("takes today and tomorrow for dates", async () => {
    expect(value(await call("timetable", { from: "tomorrow", days: 1 })).from).toBe("2026-11-17");
    expect(value(await call("mensa", { date: "today" })).date).toBe("2026-11-16");
  });

  it("says which days the upload covers when a range goes past them, by what the snapshot itself says", async () => {
    expect(value(await call("timetable", { days: 60 })).note).toBeUndefined();
    expect(value(await call("timetable", { days: 70 })).note).toContain("2026-11-02 to 2027-01-17");
    const { known: _known, ...older } = await demoSnapshotAt();
    const { handle } = await testHandler({ load: { kind: "ok", record: recordOf(older) } });
    const note = value(await callTool(handle, "timetable", { days: 60 })).note;
    expect(note).toContain("2026-11-09 to 2026-12-13");
  });

  it("answers an unknown tool with the list of tools", async () => {
    expect(errorOf(await call("grades"))).toEqual({
      code: "invalid_argument",
      message: 'There is no tool "grades".',
      hint: "Tools: overview, timetable, dates, study_progress, study_plan, documents, todos, mensa, send_flashcards.",
    });
  });
});
