import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "../learning/cardState";
import type { Rating } from "../learning/fsrs";
import { DEFAULT_LEARNING_OPTIONS } from "../learning/options";
import { rateCard } from "../learning/scheduler";
import { toDayNumber } from "../time/isoDate";
import { deriveAgentCard } from "./derive";
import { parseAgentCardsSegment } from "./parse";
import { decodeCard, encodeCard } from "./stateTuple";
import { DAY_MS, HOUR, NOW, TODAY } from "./testing";

const LAST_DAY = toDayNumber("9999-12-31");
const LAST_INSTANT = LAST_DAY * DAY_MS;
const T = NOW - 3 * DAY_MS;
//                 phase step due        ivl stab diff last reps lapses rating again first      flags buried
const REVIEW = [2, 0, TODAY + 5, 8, 9.5, 5.2, T, 4, 1, 3, 1, TODAY - 30, 0, 0];
const LEARNING = [1, 1, NOW + HOUR, 0, 1.2, 6, T, 1, 0, 1, 1, TODAY - 3, 0, 0];

const withField = (base: readonly unknown[], field: number, value: unknown): unknown[] => base.map((v, i) => (i === field ? value : v));

const COUNT_BAD = [-1, 0.5, 2 ** 53, 1e300];
const DAY_BAD = [-1, 0.5, LAST_DAY + 1, 1e300];
const INSTANT_BAD = [-1, 0.5, LAST_INSTANT + 1, 1e300];
/** Per field: the tuple it is set in, and values each a failure at that field. */
const HOSTILE: [field: number, base: readonly unknown[], bad: number[]][] = [
  [0, REVIEW, [-1, 1.5, 4, 1e300]],
  [1, LEARNING, COUNT_BAD],
  [2, REVIEW, [0, ...DAY_BAD]],
  [2, LEARNING, [0, ...INSTANT_BAD]],
  [2, withField(LEARNING, 0, 3), [0]],
  [3, REVIEW, COUNT_BAD],
  [4, REVIEW, [-1, -1e-9]],
  [5, REVIEW, [-1, -1e-9]],
  [6, REVIEW, INSTANT_BAD],
  [7, REVIEW, COUNT_BAD],
  [8, REVIEW, COUNT_BAD],
  [9, REVIEW, [-1, 1.5, 5, 1e300]],
  [10, REVIEW, COUNT_BAD],
  [11, REVIEW, DAY_BAD],
  [12, REVIEW, [-1, 1.5, 4, 1e300]],
  [13, REVIEW, DAY_BAD],
];

const segment = (tuple: unknown) => JSON.stringify({ v: 1, deck: "d", chapters: [], notes: [["k1", 0, 0, "a", "b", 0, [tuple]]] });

describe("decodeCard", () => {
  it("reads a tuple back as the stats it was written from", () => {
    const decoded = decodeCard(REVIEW);
    expect(decoded.ok && decoded.stats).toMatchObject({ phase: "review", dueDay: TODAY + 5, dueAt: null, lastReviewAt: T, again: 1 });
    expect(decodeCard(0)).toMatchObject({ ok: true, stats: { phase: "new", lastReviewAt: null } });
  });

  it("refuses a value that isn't a tuple without naming a field", () => {
    for (const value of [1, [], null, "x", new Array(15).fill(0)]) expect(decodeCard(value)).toEqual({ ok: false, field: null });
  });

  it("names the field of a negative, fractional, too large or non-number value, and parse names its whole path", () => {
    for (const [field, base, bad] of HOSTILE) {
      for (const value of [...bad, null, "1"]) {
        const tuple = withField(base, field, value);
        expect([field, value, decodeCard(tuple)]).toEqual([field, value, { ok: false, field }]);
        expect([field, value, parseAgentCardsSegment(segment(tuple))]).toEqual([field, value, { ok: false, path: ["notes", 0, 6, 0, field] }]);
      }
    }
  });

  it("refuses values JSON can't carry but a caller might pass", () => {
    for (const field of [2, 4, 5, 6]) {
      for (const value of [Number.NaN, Infinity, -Infinity]) expect(decodeCard(withField(REVIEW, field, value))).toEqual({ ok: false, field });
    }
  });

  it("accepts the last day and instant an IsoDate can name, and derive dates them without throwing at every day start", () => {
    const cases = [
      withField(withField(withField(REVIEW, 2, LAST_DAY), 11, LAST_DAY), 13, LAST_DAY),
      withField(withField(LEARNING, 2, LAST_INSTANT), 6, LAST_INSTANT),
      [2, 0, 1, 0, 1e300, 0, 0, 0, 0, 0, 0, 1, 0, 1],
      [3, 0, 1, 0, 0, 0, 1],
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3],
      // An interval no scheduler makes, longer than the days since 1970 before its due day.
      withField(REVIEW, 3, Number.MAX_SAFE_INTEGER),
    ];
    for (const tuple of cases) {
      const decoded = decodeCard(tuple);
      if (!decoded.ok) throw new Error(`refused ${JSON.stringify(tuple)} at ${decoded.field}`);
      for (let hour = 0; hour < 24; hour++) {
        const due = deriveAgentCard(decoded.stats, false, NOW, hour).due;
        expect(due === null || /^\d{4}-\d{2}-\d{2}$/.test(due), `${JSON.stringify(tuple)}: ${due}`).toBe(true);
      }
    }
    // An interval of a week: its review day is its FSRS due day.
    const last = decodeCard(withField(withField(REVIEW, 2, LAST_DAY), 3, 7));
    expect(last.ok && deriveAgentCard(last.stats, false, NOW, 4).due).toBe("9999-12-31");
  });

  it("reads every state the scheduler makes over a year of random ratings back unchanged", () => {
    let seed = 11;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const options = DEFAULT_LEARNING_OPTIONS;
    let checked = 0;
    for (let card = 0; card < 40; card++) {
      let state: CardState = newCardState();
      let t = NOW - 365 * DAY_MS + Math.floor(random() * 30) * DAY_MS;
      while (t < NOW) {
        state = rateCard(state, (1 + Math.floor(random() * 4)) as Rating, { cardId: `c${card}`, options, now: t });
        const decoded = decodeCard(JSON.parse(JSON.stringify(encodeCard(state, undefined))));
        if (!decoded.ok) throw new Error(`refused at ${decoded.field}: ${JSON.stringify(state)}`);
        const { stats } = decoded;
        expect([stats.phase, stats.step, stats.stability, stats.difficulty, stats.lastReviewAt, stats.reps, stats.lapses]).toEqual([
          state.phase, state.step, state.stability, state.difficulty, state.lastReviewAt, state.reps, state.lapses,
        ]);
        expect(stats.dueDay ?? stats.dueAt).toBe(state.phase === "review" ? state.dueDay : state.dueAt);
        deriveAgentCard(stats, false, t, options.dayStartHour);
        checked++;
        t = Math.max(t + 10 * 60_000, state.dueAt) + Math.floor(random() * 5) * DAY_MS;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});
