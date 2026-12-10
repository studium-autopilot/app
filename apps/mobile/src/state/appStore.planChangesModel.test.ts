/**
 * The Lernplan-change model check (`testing/planModel.ts`): the review's hand scenarios, then random mixed scenarios (ticks, the
 * share, other settings, Rückgängig) by seed, each against the time-ordered reference, with no record blaming the student for
 * what they didn't do. `PLAN_MODEL_SEEDS` runs more seeds than `npm test` does (the review ran 300).
 */
import { afterEach, describe, it, vi } from "vitest";
import { closeStores, DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { generate, type Scenario } from "./testing/planModel";
import { check, seeds } from "./testing/planModelRun";

// A scenario links a demo student first, about a second each; the busy machine of a full `npm test` needs room.
vi.setConfig({ testTimeout: 1_800_000, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const A = (letter: string) => `plan${letter}`.padEnd(22, "0");
type Extra = { share?: number; delay?: number; fail?: boolean; conn?: "A" | "B" };
const change = (slot: number, letter: string, asks: [string, boolean][], extra: Extra = {}) =>
  ({ kind: "change", slot, id: A(letter), conn: extra.conn ?? "A", asks, delay: extra.delay ?? 0, fail: extra.fail ?? false, ...(extra.share ? { share: extra.share } : {}) }) as const;

/** The review's minimal sequences (24.11.), by name. */
const HAND: Record<string, Scenario> = {
  H1_student_unticks_chapter_older_part_tick_returns: {
    late: false, confirmAt: 99, refresh: [1, 3, 7],
    events: [{ kind: "understood", slot: 1, id: "1" }, change(2, "A", [["1/1.1", true]], { delay: 5 }), { kind: "understood", slot: 3, id: "1" }],
  },
  H2_newer_part_untick_then_older_chapter_tick: {
    late: false, confirmAt: 99, refresh: [2, 5],
    events: [change(1, "A", [["1", true]], { delay: 4 }), change(2, "B", [["1/1.1", false]])],
  },
  H2b_same_via_failOnce: {
    late: false, confirmAt: 99, refresh: [2, 3],
    events: [change(1, "A", [["1", true]], { delay: 1, fail: true }), change(2, "B", [["1/1.1", false]])],
  },
  H3_undo_rewrites_asserted_row: {
    late: false, confirmAt: 99, refresh: [2, 6],
    events: [{ kind: "heute", slot: 1, id: "3" }, change(2, "A", [["3", true]], { share: 60 }), change(3, "C", [["3", false]], { delay: 3 }), { kind: "undo", slot: 4 }],
  },
  H4_other_setting_blocks_share: {
    late: false, confirmAt: 99, refresh: [3],
    events: [change(1, "A", [], { share: 60, delay: 2 }), { kind: "other", slot: 2 }],
  },
  H5_older_part_untick_after_student_chapter_tick: {
    late: false, confirmAt: 99, refresh: [3],
    events: [change(1, "A", [["1/1.2", false]], { delay: 2 }), { kind: "understood", slot: 2, id: "1" }],
  },
  H6_student_part_untick_under_ticked_chapter_older_part_tick: {
    late: false, confirmAt: 99, refresh: [1, 4],
    events: [{ kind: "heute", slot: 1, id: "1" }, change(2, "A", [["1/1.1", true]], { delay: 2 }), { kind: "understood", slot: 3, id: "1/1.1" }],
  },
  H7_chapter_tick_asserts_parts_then_heute_uncheck: {
    late: false, confirmAt: 99, refresh: [2, 3],
    events: [change(1, "A", [["1/1.2", true]], { delay: 2 }), change(2, "B", [["1", true]]), { kind: "heute", slot: 4, id: "1" }],
  },
  H8_late_chapter_untick_left_whole_for_a_newer_part: {
    late: true, confirmAt: 5, refresh: [1, 3, 5],
    events: [change(1, "C", [["1/1.1", true], ["1/1.2", true]]), change(2, "B", [["1", false]], { conn: "B" }), change(3, "A", [["1/1.3", true]])],
  },
};

/** Seeds the 300 and 200 runs of 24.11. failed on (a sub-chapter untick whose chapter the student wrote before it applied). */
const FOUND: [number, boolean][] = [[49, false], [1007, true], [1104, true], [1146, true]];

describe("Lernplan changes against the time-ordered model", () => {
  it("regression: the review's hand scenarios and the seeds the long runs found", async () => {
    await check([...Object.entries(HAND), ...FOUND.map(([seed, ticks]): [string, Scenario] => [`seed ${seed}`, generate(seed, ticks)])]);
  });

  it("random mixed scenarios", async () => {
    await check(seeds(1, 40).map((seed) => [`seed ${seed}`, generate(seed)]));
  });
});
