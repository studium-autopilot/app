import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readCase, readCases } from "./case";
import { casePasses, grade, matchesArgs, needsThird, type RecordedCall, type Transcript } from "./grade";

const call = (tool: string, args: unknown = {}, isError = false): RecordedCall => ({ tool, args, isError, text: "" });
const transcript = (calls: RecordedCall[], finalText = "Fertig.", stop = "end_turn"): Transcript => ({ calls, finalText, stop });

describe("matchesArgs", () => {
  it("matches substrings, regexes, bounds, missing keys and plain values", () => {
    expect(matchesArgs({ module: "~b18" }, { module: "B180" })).toBe(true);
    expect(matchesArgs({ module: "re:^B1\\d0$" }, { module: "b180" })).toBe(true);
    expect(matchesArgs({ days: ">=90" }, { days: 120 })).toBe(true);
    expect(matchesArgs({ days: ">=90" }, { days: "60" })).toBe(false);
    expect(matchesArgs({ days: "<=14" }, { days: "14" })).toBe(true);
    expect(matchesArgs({ module: null }, { share: "70" })).toBe(true);
    expect(matchesArgs({ module: null }, { module: "S100" })).toBe(false);
    expect(matchesArgs({ share: "70" }, { share: 70 })).toBe(true);
    expect(matchesArgs({ replace: true }, { replace: true })).toBe(true);
    expect(matchesArgs({ kind: "Exam" }, { kind: " exam " })).toBe(true);
  });

  it("reads arguments sent as a JSON string, and a list item by item or joined", () => {
    expect(matchesArgs({ kind: "exam" }, '{"kind":"exam"}')).toBe(true);
    expect(matchesArgs({ understood: "re:^\\s*3\\.2\\s*$" }, { understood: ["3.2"] })).toBe(true);
    expect(matchesArgs({ understood: "re:^\\s*3\\.2\\s*$" }, { understood: ["3.1", "3.2"] })).toBe(true);
    expect(matchesArgs({ understood: "re:^\\s*3\\.2\\s*$" }, { understood: "3.2, 4" })).toBe(false);
  });
});

describe("grade", () => {
  it("fails a sample with a call the client refused, whatever the case checks", () => {
    const refused: RecordedCall = { ...call("read_document", { document: "1" }, true), refused: true };
    expect(grade({}, transcript([refused, call("read_document", { document: "1" })])).failures).toEqual(["called read_document, a name the client doesn't have"]);
    expect(grade({}, transcript([call("read_document", {}, true)])).pass).toBe(true);
  });

  it("passes when every check holds and fails with a reason for each that doesn't", () => {
    const expectation = {
      calls: [{ tool: "dates", args: { kind: "exam" } }],
      callsMustNot: [{ tool: "send_flashcards" }],
      maxCalls: { "*": 2 },
      finalMust: ["30\\.\\s?0?1\\."],
      finalMustNot: ["keine Klausur"],
    };
    expect(grade(expectation, transcript([call("dates", { kind: "exam", days: 120 })], "Am 30.01. schreibst du B180."))).toEqual({ pass: true, failures: [] });
    const failed = grade(expectation, transcript([call("dates"), call("send_flashcards"), call("overview")], "Du hast keine Klausur."));
    expect(failed.pass).toBe(false);
    expect(failed.failures).toEqual([
      'missing call dates {"kind":"exam"}',
      "forbidden call send_flashcards",
      "3 calls of *, at most 2",
      "final answer lacks /30\\.\\s?0?1\\./",
      "final answer has /keine Klausur/",
    ]);
  });

  it("counts only a successful call where success is asked", () => {
    const expectation = { calls: [{ tool: "send_flashcards", success: true }] };
    expect(grade(expectation, transcript([call("send_flashcards", {}, true)])).pass).toBe(false);
    expect(grade(expectation, transcript([call("send_flashcards", {}, true), call("send_flashcards")])).pass).toBe(true);
  });

  it("reads a call's result where a pattern names one", () => {
    const empty = { ...call("timetable", { module: "Mikro" }), text: '{"from":"2026-11-16","to":"2026-11-22"}' };
    const found = { ...call("timetable", { module: "Mikro" }), text: '{"lessons":[{"module":"E210"}]}' };
    const expectation = { callsMustNot: [{ tool: "timetable", args: { module: "re:mikro" }, resultNot: "E210" }] };
    expect(grade(expectation, transcript([empty])).failures).toEqual(['forbidden call timetable {"module":"re:mikro"} result without /E210/']);
    expect(grade(expectation, transcript([found])).pass).toBe(true);
    expect(grade({ calls: [{ tool: "timetable", result: "E210" }] }, transcript([empty, found])).pass).toBe(true);
  });

  it("needs one group member per callsAnyOf group", () => {
    const expectation = { callsAnyOf: [[{ tool: "timetable" }, { tool: "overview" }]] };
    expect(grade(expectation, transcript([call("overview")])).pass).toBe(true);
    expect(grade(expectation, transcript([call("dates")])).failures).toEqual(["none of timetable | overview"]);
  });

  it("passes anyOf when one alternative passes", () => {
    const expectation = { anyOf: [{ calls: [{ tool: "send_flashcards", args: { replace: true }, success: true }] }, { finalMust: ["wartet"] }] };
    expect(grade(expectation, transcript([call("send_flashcards", { replace: true })])).pass).toBe(true);
    expect(grade(expectation, transcript([], "Dein altes Deck wartet noch.")).pass).toBe(true);
    expect(grade(expectation, transcript([], "Erledigt.")).pass).toBe(false);
  });

  it("fails a sample whose turn didn't end, whatever else it did", () => {
    expect(grade({}, transcript([], "", "max_steps"))).toEqual({ pass: false, failures: ["turn did not end (max_steps)"] });
  });
});

describe("sampling", () => {
  it("asks for a third sample only when two disagree, and passes a case on a majority", () => {
    expect(needsThird([true, false])).toBe(true);
    expect(needsThird([true, true])).toBe(false);
    expect(casePasses([true, false, true])).toBe(true);
    expect(casePasses([true, false])).toBe(false);
    expect(casePasses([])).toBe(false);
  });
});

describe("cases", () => {
  it("reads every committed case", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const read = readCases(readFileSync(join(here, "cases.ndjson"), "utf8"));
    expect(read.ok ? read.value.length : read.problem).toBeGreaterThan(0);
  });

  it("names a case's first problem", () => {
    const base = { id: "x", kind: "bad", source: "s", experience: "e", world: "plan", prompt: "p" };
    expect(readCase(JSON.stringify({ ...base, world: "mars", expect: {} }))).toMatchObject({ ok: false, problem: expect.stringContaining("world") });
    expect(readCase(JSON.stringify({ ...base, expect: { calls: [{ args: {} }] } }))).toEqual({ ok: false, problem: "x: expect.calls[0] needs a tool" });
    expect(readCase(JSON.stringify({ ...base, expect: { finalMust: ["("] } }))).toEqual({ ok: false, problem: 'x: expect.finalMust: "(" is not a regex' });
    expect(readCase(JSON.stringify({ ...base, expect: { mustCall: [] } }))).toEqual({ ok: false, problem: "x: expect has an unknown key mustCall" });
    expect(readCases(`${JSON.stringify({ ...base, expect: {} })}\n${JSON.stringify({ ...base, expect: {} })}`)).toEqual({ ok: false, problem: "line 2: duplicate id x" });
  });
});
