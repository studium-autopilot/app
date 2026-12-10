import { describe, expect, it } from "vitest";
import {
  currentOptions,
  DEFAULT_LEARNING_OPTIONS,
  formatSteps,
  normalizeLearningOptions,
  optionsAt,
  optionVersionsRow,
  parseSteps,
  readOptionVersions,
  withOptions,
} from "./options";

const T = Date.UTC(2026, 10, 9, 9, 0);

describe("learning options", () => {
  it("reads a stored value field by field", () => {
    const o = normalizeLearningOptions({ newPerModule: 30, newTotal: -1, desiredRetention: 0.5, learningSteps: [1, 30], relearningSteps: "10m", weights: [1], newOrder: "random", burySiblings: false });
    expect(o).toMatchObject({ newPerModule: 30, newTotal: 20, desiredRetention: 0.9, learningSteps: [1, 30], relearningSteps: [10], newOrder: "random", burySiblings: false });
    expect(o.weights).toBe(DEFAULT_LEARNING_OPTIONS.weights);
    expect(normalizeLearningOptions("damaged")).toEqual(DEFAULT_LEARNING_OPTIONS);
  });

  it("reads and writes steps as Anki does", () => {
    expect(parseSteps("1m 10m")).toEqual([1, 10]);
    expect(parseSteps(" 30s  1h 2d ")).toEqual([0.5, 60, 2880]);
    expect(parseSteps("10 1,5h")).toEqual([10, 90]);
    expect(parseSteps("")).toEqual([]);
    expect(parseSteps("1x")).toBeNull();
    expect(parseSteps("0m")).toBeNull();
    expect(formatSteps([0.5, 1, 10, 90, 120, 2880])).toBe("30s 1m 10m 90m 2h 2d");
  });

  it("keeps versions: a scheduling change after learning starts a new one, other changes edit the newest", () => {
    const first = withOptions([], { newPerModule: 30 }, T, T - 5000);
    expect(first).toEqual([{ from: T, options: { ...DEFAULT_LEARNING_OPTIONS, newPerModule: 30 } }]);
    // Limits only: in place, even after learning.
    expect(withOptions(first, { newTotal: 40 }, T + 60_000, T + 30_000)).toHaveLength(1);
    // Retention after a rating: from after the latest event, which lies ahead of the clock here.
    const second = withOptions(first, { desiredRetention: 0.85 }, T + 60_000, T + 90_000);
    expect(second.map((v) => v.from)).toEqual([T, T + 90_001]);
    expect(optionsAt(second, T + 90_000).desiredRetention).toBe(0.9);
    expect(optionsAt(second, T + 90_001).desiredRetention).toBe(0.85);
    expect(optionsAt(second, T - 1)).toBe(DEFAULT_LEARNING_OPTIONS);
    // Trying another value before anything was learned with it: still two versions.
    expect(withOptions(second, { desiredRetention: 0.8 }, T + 120_000, T + 90_000).map((v) => v.options.desiredRetention)).toEqual([0.9, 0.8]);
    expect(currentOptions(second).desiredRetention).toBe(0.85);
  });

  it("stores versions without the fixed parts and reads them back", () => {
    const versions = withOptions([], { learningSteps: [1, 30] }, T, 0);
    const row = JSON.parse(JSON.stringify(optionVersionsRow(versions)));
    expect(row.versions[0].options.weights).toBeUndefined();
    expect(readOptionVersions(row)).toEqual(versions);
    expect(readOptionVersions({ versions: [{ from: "x" }, null] })).toEqual([]);
  });
});
