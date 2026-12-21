import { describe, expect, it } from "vitest";
import { isModuleCode } from "../moduleCode";
import { normalizePlanDay, normalizePlanSettings } from "./settings";

/** An invented code in a form this build's shapes don't know, as a newer build on another device may write it. */
const NEWER = "NEU-B 7.IIa";
const roundTrip = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

describe("stored study-plan records with a code of a form this build doesn't know", () => {
  it("is a form this build doesn't know", () => {
    expect(isModuleCode(NEWER)).toBe(false);
  });

  it("keeps the code in 'Zeit je Kapitel' through read and write", () => {
    const settings = normalizePlanSettings({ timeByPastExams: ["B110", NEWER, "", 7, "B110\n"] });
    expect(settings.timeByPastExams).toEqual(["B110", NEWER]);
    expect(normalizePlanSettings(roundTrip(settings))).toEqual(settings);
  });

  it("keeps Heute's checked chapter and to-do rows of that module through read and write", () => {
    const chapter = {
      id: "c1",
      rank: 0,
      due: "2026-12-20",
      minutes: 30,
      kind: "chapter",
      moduleCode: NEWER,
      index: 2,
      key: `${NEWER}:WS 2026/27:3`,
      from: 0,
      to: 0.5,
      parts: [`${NEWER}:WS 2026/27:3/3.1`],
      overdue: false,
    };
    const todo = {
      id: "t1",
      rank: 1,
      due: "2026-12-21",
      minutes: 15,
      kind: "todo",
      todoId: "todo-1",
      moduleCode: NEWER,
    };
    const day = normalizePlanDay({ on: "2026-12-14", minutes: 90, done: [chapter, todo] });
    expect(day).toEqual({ on: "2026-12-14", minutes: 90, done: [chapter, todo] });
    expect(normalizePlanDay(roundTrip(day))).toEqual(day);
  });

  it("still drops a chapter row whose code no build writes", () => {
    const row = {
      id: "c1",
      rank: 0,
      due: "2026-12-20",
      minutes: 30,
      kind: "chapter",
      moduleCode: "B110\n",
      index: 0,
      key: "k",
      from: 0,
      to: 1,
      parts: [],
    };
    expect(normalizePlanDay({ on: "2026-12-14", minutes: null, done: [row] })?.done).toEqual([]);
  });
});
