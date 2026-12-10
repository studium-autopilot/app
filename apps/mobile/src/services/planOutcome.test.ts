import { describe, expect, it } from "vitest";
import type { PlanChange } from "@studium-autopilot/connector/client";
import { DEFAULT_PLAN_SETTINGS, type ChapterList } from "@studium-autopilot/core";
import type { RowOrigin, TickRow, Written } from "../data/userRepo";
import { planOutcome, type ReceivedChange } from "./planOutcome";

const SENT = 1_000;
const NOW = 5_000;
const key = (id: string) => `E101:WS 2026/27:${id}`;
const LIST = {
  moduleCode: "E101",
  semester: "WS 2026/27",
  chapters: [
    { key: key("1"), parts: [{ key: key("1/1.1") }, { key: key("1/1.2") }, { key: key("1/1.3") }] },
    { key: key("2"), parts: [] },
  ],
} as unknown as ChapterList;

/** A tick whose value counts from `effectiveAt`, written by `origin`. */
const tick = (id: string, done: boolean, effectiveAt = 500, origin: RowOrigin = "student"): TickRow => ({
  key: key(id),
  moduleCode: "E101",
  done,
  updatedAt: NOW,
  origin,
  effectiveAt,
});
const E101 = { v: 1 as const, module: "E101", semester: "WS 2026/27" };
const received = (change: PlanChange | null, late = false): ReceivedChange => ({ id: "c", sent: SENT, from: null, change, late });
const stored = (ticks: TickRow[], settingsWritten: Written | null = null) => ({ ticks, settings: DEFAULT_PLAN_SETTINGS, settingsWritten });
/** The keys whose value the change moved, with the new value; the rest it writes unchanged. */
const moved = (outcome: ReturnType<typeof planOutcome>) =>
  (outcome.record?.rows ?? []).filter(([, before, after]) => before !== after).map(([k, , after]) => [k, after]);
const written = (outcome: ReturnType<typeof planOutcome>) => outcome.ticks.map((t) => t.key);

describe("planOutcome", () => {
  it("follows the chapter sheet's rules and writes every key an item decides, also what already held", () => {
    const outcome = planOutcome(received({ ...E101, notUnderstood: ["1/1.2"] }), [LIST], stored([tick("1", true)]), NOW);
    expect(outcome.record?.rows).toEqual([
      [key("1"), 1, 0],
      [key("1/1.1"), 0, 1],
      [key("1/1.3"), 0, 1],
      [key("1/1.2"), 0, 0],
    ]);
    expect(written(outcome)).toEqual([key("1"), key("1/1.1"), key("1/1.3"), key("1/1.2")]);
    expect(outcome.changed).toBe(true);
  });

  it("decides a chapter tick for the chapter alone: its sub-chapters keep their own ticks", () => {
    expect(written(planOutcome(received({ ...E101, understood: ["1"] }), [LIST], stored([]), NOW))).toEqual([key("1")]);
  });

  it("in order, keeps each key the student decided after the change was sent, and counts the item", () => {
    const later = stored([tick("1/1.1", true), tick("1/1.2", true), tick("1/1.3", true, SENT + 1)]);
    const outcome = planOutcome(received({ ...E101, notUnderstood: ["1"] }), [LIST], later, NOW);
    expect(moved(outcome)).toEqual([
      [key("1/1.1"), 0],
      [key("1/1.2"), 0],
    ]);
    expect(written(outcome)).not.toContain(key("1/1.3"));
    expect(outcome.record).toMatchObject({ kept: 1 });
  });

  it("in order, unticks a sub-chapter alone when the student wrote its chapter after it was sent, as the change saw it otherwise", () => {
    // What the chapter was at `sent` is gone, so what the untick meant for 1.1 and 1.3 is too.
    const later = stored([tick("1", true, SENT + 1), tick("1/1.2", true)]);
    const outcome = planOutcome(received({ ...E101, notUnderstood: ["1/1.2"] }), [LIST], later, NOW);
    expect([written(outcome), moved(outcome), outcome.record?.kept]).toEqual([[key("1/1.2")], [[key("1/1.2"), 0]], 1]);
    // Its chapter from before: the untick applies by the rules.
    expect(moved(planOutcome(received({ ...E101, notUnderstood: ["1/1.2"] }), [LIST], stored([tick("1", true, SENT - 1)]), NOW))).toHaveLength(3);
    // The change ticked the chapter itself: the untick reads the change's tick, though the student's newer untick stays.
    const own = planOutcome(received({ ...E101, understood: ["1"], notUnderstood: ["1/1.2"] }), [LIST], stored([tick("1", false, SENT + 1)]), NOW);
    expect(moved(own)).toEqual([
      [key("1/1.1"), 1],
      [key("1/1.3"), 1],
    ]);
  });

  it("late, leaves an item whole when anything it decides counts from later, and blames only the student's", () => {
    const newer = stored([tick("1/1.3", true, SENT + 1, "assistant"), tick("1/1.1", true)], { origin: "assistant", at: SENT + 3 });
    const late = planOutcome(received({ ...E101, notUnderstood: ["1", "2"], share: 70 }, true), [LIST], newer, NOW);
    expect(written(late)).toEqual([key("2")]);
    // Nothing the student did, nothing changed: no record, so no line that blames them.
    expect([late.settings, late.changed, late.record]).toEqual([null, false, null]);
    // The same in order: each key on its own (a newer assistant row can't occur then; the student's is kept).
    const student = stored([tick("1/1.3", true, SENT + 1), tick("1/1.1", true)]);
    expect(planOutcome(received({ ...E101, notUnderstood: ["1"] }, true), [LIST], student, NOW).record).toMatchObject({ kept: 1, rows: [] });
    expect(moved(planOutcome(received({ ...E101, notUnderstood: ["1"] }), [LIST], student, NOW))).toEqual([[key("1/1.1"), 0]]);
    // In order, a newer row is the student's in every flow; were it another writer's, it would stay without a word.
    const other = stored([tick("1/1.3", true, SENT + 1, "assistant"), tick("1/1.1", true)]);
    expect(planOutcome(received({ ...E101, notUnderstood: ["1"] }), [LIST], other, NOW).record).toMatchObject({ kept: 0 });
  });

  it("counts ids of a list the module no longer has as missing, and applies the share alone", () => {
    const outcome = planOutcome(received({ ...E101, semester: "SS 2026", understood: ["1"], share: 70 }), [LIST], stored([]), NOW);
    expect(outcome.ticks).toEqual([]);
    expect(outcome.settings?.sharePercent).toBe(70);
    expect(outcome.record).toMatchObject({ missing: 1, share: [null, 70] });
  });

  it("keeps the share the student set since, by the share's own time, and writes a share that held with its time", () => {
    expect(planOutcome(received({ v: 1, share: 70 }), [LIST], stored([], { origin: "student", at: SENT + 1 }), NOW)).toMatchObject({
      settings: null,
      record: { shareKept: true },
    });
    // A row the student wrote without setting the share counts from 0: the change's share applies.
    expect(planOutcome(received({ v: 1, share: 70 }), [LIST], stored([], { origin: "student", at: 0 }), NOW).settings?.sharePercent).toBe(70);
    const held = { ...stored([tick("2", true)]), settings: { ...DEFAULT_PLAN_SETTINGS, sharePercent: 70 } };
    expect(planOutcome(received({ ...E101, understood: ["2"], share: 70 }), [LIST], held, NOW)).toMatchObject({
      ticks: [{ key: key("2"), done: true }],
      settings: { sharePercent: 70 },
      changed: false,
      record: null,
    });
  });

  it("records a change that didn't open without touching anything", () => {
    expect(planOutcome(received(null), [LIST], stored([]), NOW)).toMatchObject({ ticks: [], settings: null, record: { broken: true, rows: [] } });
  });
});
