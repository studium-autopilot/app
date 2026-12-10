import { describe, expect, it } from "vitest";
import { cardsOfNote } from "./cards";
import { createClock, stampEvent, type DeviceClock } from "./clock";
import { dayPlan, moreNew, type DayPlanInput, type PlanCard } from "./dayPlan";
import type { EventBody, LearningEvent } from "./events";
import { DEFAULT_LEARNING_OPTIONS, type LearningOptions } from "./options";
import { parseCardText } from "./parseText";
import { replay } from "./replay";

/** A tag of zeros: these tests read ids, not what keeps two devices' ids apart. */
const noTag = () => 0;

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 17, 8, 0); // Sat 17.10.2026, 10:00 Berlin

let position = 0;
function deck(text: string, deckId: string, limitKey = deckId, paused = false): PlanCard[] {
  return parseCardText(text).notes.flatMap((note) =>
    cardsOfNote({ id: note.id as string, kind: note.kind, front: note.front }).map((c) => ({
      id: c.id,
      noteId: note.id as string,
      deckId,
      limitKey,
      position: position++,
      paused,
    })),
  );
}
const many = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `Q${i} :: A ^k${prefix}${String(i).padStart(5, "0")}`).join("\n\n");
const id = (prefix: string, i: number) => `k${prefix}${String(i).padStart(5, "0")}`;

function log(entries: [number, EventBody][]): LearningEvent[] {
  let clock: DeviceClock = createClock("iphone");
  return entries
    .sort((a, b) => a[0] - b[0])
    .map(([t, body]) => {
      const r = stampEvent(clock, t, body, noTag);
      clock = r.clock;
      return r.event;
    });
}
const rate = (cardId: string, rating: 1 | 2 | 3 | 4 = 3): EventBody => ({ kind: "rate", cardId, rating, durationMs: 1000 });

function plan(cards: PlanCard[], events: LearningEvent[] = [], o: Partial<LearningOptions> = {}, rest: Partial<DayPlanInput> = {}) {
  const r = replay(events);
  return dayPlan({ cards, scope: { kind: "all" }, states: r.states, reviews: r.reviews, options: { ...DEFAULT_LEARNING_OPTIONS, ...o }, now: NOW, ...rest });
}

describe("day plan", () => {
  const b110 = deck(many("b", 30) + "\n\nU ::: V ^kbu0000", "d-b110", "B110");
  const s100 = deck("X :: Y ^ks00000", "d-s100", "S100");
  const both = [...b110, ...s100];
  const perModuleOnly = { newTotal: 9999 };

  it("limits new cards per module and buries siblings", () => {
    const p = plan(both, [], perModuleOnly);
    expect(p.new).toHaveLength(21);
    expect(p.heldBack).toHaveLength(11);
    expect(plan(both, [], { ...perModuleOnly, newPerModule: 100 }).new.filter((c) => c.startsWith("kbu")).length).toBe(1);
  });

  it("brings siblings on the same day when burying is off, and new cards in a seeded order when asked", () => {
    expect(plan(both, [], { ...perModuleOnly, newPerModule: 100, burySiblings: false }).new.filter((c) => c.startsWith("kbu"))).toHaveLength(2);
    const random = plan(b110, [], { newOrder: "random" }).new;
    expect(random).not.toEqual(plan(b110).new);
    expect(random).toEqual(plan(b110, [], { newOrder: "random" }).new);
  });

  it("counts today's new cards and shows due learning steps", () => {
    const today = log(Array.from({ length: 15 }, (_, i) => [NOW - 2 * HOUR + i * 1000, rate(id("b", i))]));
    const p = plan(both, today, perModuleOnly);
    expect(p.new.filter((c) => c.startsWith("kb"))).toHaveLength(5);
    expect(p.learningNow).toHaveLength(15);
    expect(plan(both, today, perModuleOnly, { extraNew: { perKey: { B110: 10 }, total: 0 } }).new.filter((c) => c.startsWith("kb"))).toHaveLength(15);
  });

  it("puts due cards in, buried cards out", () => {
    const events = log([
      [NOW - 30 * DAY, rate(id("b", 0), 4)],
      [NOW - 30 * DAY, rate(id("b", 1), 4)],
      [NOW - MIN, { kind: "bury", cardId: id("b", 1) }],
    ]);
    const p = plan(both, events, perModuleOnly);
    expect(p.due).toEqual([id("b", 0)]);
    expect(p.new.includes(id("b", 1))).toBe(false);
    expect([p.new.length, p.learningNow.length]).toEqual([21, 0]);
  });

  it("limits new cards across modules: alternating, counting cards outside the scope, exactly 10 more", () => {
    const b = deck(many("c", 30), "d-c", "B110");
    const s = deck(many("t", 30), "d-t", "S100");
    const cards = [...b, ...s];
    const p = plan(cards);
    expect(p.new).toHaveLength(20);
    expect(p.new.slice(0, 4)).toEqual([id("c", 0), id("t", 0), id("c", 1), id("t", 1)]);
    expect(p.heldBack).toHaveLength(40);
    const twelve = log(Array.from({ length: 12 }, (_, i) => [NOW - HOUR + i * 1000, rate(id("t", i))]));
    expect(plan(cards, twelve, {}, { scope: { kind: "limitKey", key: "B110" } }).new).toHaveLength(8);
    const more = moreNew(p);
    expect(more).toEqual({ extra: { perKey: { B110: 5, S100: 5 }, total: 10 }, freed: 10 });
    expect(plan(cards, [], {}, { extraNew: more.extra }).new).toHaveLength(30);
    const moduleOnly = plan(cards, [], perModuleOnly);
    expect(plan(cards, [], perModuleOnly, { extraNew: moreNew(moduleOnly).extra }).new).toHaveLength(moduleOnly.new.length + 10);
    expect(moreNew(plan(b.slice(0, 3))).freed).toBe(0);
    const all = moreNew(p, undefined, Infinity);
    expect(all).toEqual({ extra: { perKey: { B110: 20, S100: 20 }, total: 40 }, freed: 40 });
    expect(plan(cards, [], {}, { extraNew: all.extra })).toMatchObject({ heldBack: [] });
    expect(plan(cards, [], {}, { extraNew: all.extra }).new).toHaveLength(60);
  });

  it("counts a module's limit over all its sub-decks (plugin bug #13)", () => {
    const first = deck(many("e", 25), "d-first", "B110");
    const second = deck(many("f", 25), "d-second", "B110");
    const learnt = log(Array.from({ length: 20 }, (_, i) => [NOW - HOUR + i * 1000, rate(id("e", i))]));
    const p = plan([...first, ...second], learnt, perModuleOnly, { scope: { kind: "deck", deckId: "d-second" } });
    expect(p.new).toEqual([]);
    expect(p.heldBack.length).toBeGreaterThan(0);
    expect(plan([...first, ...second], [], perModuleOnly, { scope: { kind: "deck", deckId: "d-second" } }).new).toHaveLength(20);
  });

  it("has an overall review limit next to the one per module", () => {
    const a = deck(many("g", 150), "d-g", "A100");
    const b = deck(many("h", 150), "d-h", "B100");
    const learnt = log([...a, ...b].map((c, i) => [NOW - 30 * DAY + i, rate(c.id, 4)] as [number, EventBody]));
    const p = plan([...a, ...b], learnt, { newTotal: 0 });
    expect([p.due.length, p.dueHeldBack]).toEqual([200, 100]);
    expect(plan([...a, ...b], learnt, { newTotal: 0, reviewsTotal: 1000 }).due).toHaveLength(300);
    const perModule = plan([...a, ...b], learnt, { newTotal: 0, reviewsTotal: 1000, reviewsPerModule: 100 });
    expect(perModule.due).toHaveLength(200);
  });

  it("never brings learnt cards, and brings a card not learnt yet a week after its last review at the latest", () => {
    const card = id("b", 0);
    const stateOf = (events: LearningEvent[]) => replay(events).states.get(card)!;
    // The learning steps, then Good on day 2: FSRS gives an interval of about 11 days, the plan brings it after 7.
    const steps = (): [number, EventBody][] => [
      [NOW - 9 * DAY - 10 * MIN, rate(card)],
      [NOW - 9 * DAY, rate(card)],
      [NOW - 7 * DAY, rate(card)],
    ];
    const young = log(steps());
    expect(stateOf(young).intervalDays).toBeGreaterThan(7);
    expect(plan(both, young, perModuleOnly).due).toEqual([card]);
    expect(plan(both, young, perModuleOnly, { now: NOW - DAY }).due).toEqual([]);
    // Good once more: learnt, and out of the daily plan for good.
    const learnt = log([...steps(), [NOW, rate(card)]]);
    expect(stateOf(learnt).stability).toBeGreaterThanOrEqual(21);
    expect(plan(both, learnt, perModuleOnly, { now: NOW + 365 * DAY }).due).toEqual([]);
  });

  it("leaves paused decks out", () => {
    const paused = deck("A :: 1 ^kp00001", "d-p", "P100", true);
    expect(plan([...s100, ...paused]).new).toEqual(["ks00000"]);
  });
});
