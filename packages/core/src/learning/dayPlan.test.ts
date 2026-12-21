import { describe, expect, it } from "vitest";
import { cardsOfNote } from "./cards";
import { createClock, stampEvent, type DeviceClock } from "./clock";
import { dayPlan, moreNew, type DayPlanInput, type PlanCard } from "./dayPlan";
import type { EventBody, LearningEvent } from "./events";
import { DEFAULT_LEARNING_OPTIONS, type LearningOptions } from "./options";
import { parseCardText } from "./parseText";
import { replay } from "./replay";

const noTag = () => 0;
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 17, 8, 0);

let pos = 0;
function deck(text: string, deckId: string, limitKey = deckId, paused = false): PlanCard[] {
  return parseCardText(text).notes.flatMap((note) =>
    cardsOfNote({ id: note.id as string, kind: note.kind, front: note.front }).map((c) => ({
      id: c.id,
      noteId: note.id as string,
      deckId,
      limitKey,
      position: pos++,
      paused,
    })),
  );
}
const many = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => `Q${i} :: A ^k${prefix}${String(i).padStart(5, "0")}`).join("\n\n");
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
const rate = (cardId: string, rating: 1 | 2 | 3 | 4 = 3): EventBody => ({
  kind: "rate",
  cardId,
  rating,
  durationMs: 1000,
});
function plan(
  cards: PlanCard[],
  events: LearningEvent[] = [],
  o: Partial<LearningOptions> = {},
  rest: Partial<DayPlanInput> = {},
) {
  const r = replay(events);
  return dayPlan({
    cards,
    scope: { kind: "all" },
    states: r.states,
    reviews: r.reviews,
    options: { ...DEFAULT_LEARNING_OPTIONS, ...o },
    now: NOW,
    ...rest,
  });
}

describe("day plan", () => {
  const b110 = deck(many("b", 25) + "\n\nU ::: V ^kbu0000", "d-b110", "B110");
  const s100 = deck(many("s", 25), "d-s100", "S100");
  const both = [...b110, ...s100];

  it("enforces total/per-module new limits, buries siblings, alternates modules, and frees extra cards", () => {
    const p = plan(both);
    expect(p.new).toHaveLength(20);
    expect(p.new.slice(0, 4)).toEqual([id("b", 0), id("s", 0), id("b", 1), id("s", 1)]);
    expect(plan(both, [], { newTotal: 9999, newPerModule: 100 }).new.filter((c) => c.startsWith("kbu"))).toHaveLength(
      1,
    );
    expect(
      plan(both, [], { newTotal: 9999, newPerModule: 100, burySiblings: false }).new.filter((c) => c.startsWith("kbu")),
    ).toHaveLength(2);
    const more = moreNew(p);
    expect(plan(both, [], {}, { extraNew: more.extra }).new).toHaveLength(30);
  });

  it("shares a module's limit across sub-decks and excludes paused decks and buried cards", () => {
    const sub1 = deck(many("e", 25), "d-1", "M1");
    const sub2 = deck(many("f", 25), "d-2", "M1");
    const learnt = log(Array.from({ length: 20 }, (_, i) => [NOW - HOUR + i * 1000, rate(id("e", i))]));
    expect(
      plan([...sub1, ...sub2], learnt, { newTotal: 9999 }, { scope: { kind: "deck", deckId: "d-2" } }).new,
    ).toEqual([]);
    const paused = deck("A :: 1 ^kp00001", "d-p", "P100", true);
    expect(plan([s100[0]!, ...paused]).new).toEqual([id("s", 0)]);
    const buried = log([
      [NOW - 30 * DAY, rate(id("b", 0), 4)],
      [NOW - MIN, { kind: "bury", cardId: id("b", 0) }],
    ]);
    expect(plan(b110, buried).due).toEqual([]);
  });

  it("caps unlearnt review gaps at 7 days and leaves learnt cards (stability >= 21) out of the daily plan", () => {
    const card = id("b", 0);
    const steps: [number, EventBody][] = [
      [NOW - 9 * DAY - 10 * MIN, rate(card)],
      [NOW - 9 * DAY, rate(card)],
      [NOW - 7 * DAY, rate(card)],
    ];
    expect(plan(both, log(steps), { newTotal: 9999 }).due).toEqual([card]);
    expect(plan(both, log([...steps, [NOW, rate(card)]]), { newTotal: 9999 }, { now: NOW + 365 * DAY }).due).toEqual(
      [],
    );
  });
});
