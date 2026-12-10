import { describe, expect, it } from "vitest";
import { newCardState, type CardState } from "./cardState";
import { checkOverview, checkRound, type CheckInput } from "./check";
import { learningDay, learningDayStart } from "./day";
import type { PlanCard } from "./dayPlan";

const HOUR = 4;
const NOW = Date.UTC(2026, 11, 5, 9, 0);
const TODAY = learningDay(NOW, HOUR);
const at = (daysAgo: number) => learningDayStart(TODAY - daysAgo, HOUR) + 3_600_000;

const card = (id: string, deckId = "d1", limitKey = "S100", paused = false): PlanCard => ({ id, noteId: id, deckId, limitKey, position: 0, paused });
/** A learnt card last rated `daysAgo` with this stability. */
const learnt = (daysAgo: number, stability = 30, extra: Partial<CardState> = {}): CardState => ({
  ...newCardState(),
  phase: "review",
  stability,
  difficulty: 5,
  intervalDays: Math.round(stability),
  lastReviewAt: at(daysAgo),
  dueDay: TODAY - daysAgo + Math.round(stability),
  ...extra,
});

function input(entries: [PlanCard, CardState][], scope: CheckInput["scope"] = { kind: "all" }): CheckInput {
  return { cards: entries.map(([c]) => c), states: new Map(entries.map(([c, s]) => [c.id, s])), scope, now: NOW, dayStartHour: HOUR };
}

describe("check", () => {
  it("asks the cards most likely forgotten first", () => {
    const i = input([
      [card("fresh"), learnt(2)],
      [card("old"), learnt(60)],
      [card("middle"), learnt(20)],
      [card("weak"), learnt(20, 22)],
    ]);
    expect(checkRound(i)).toEqual(["old", "weak", "middle", "fresh"]);
    expect(checkRound(i, 2)).toEqual(["old", "weak"]);
  });

  it("takes only learnt cards, not suspended ones, nor those of paused decks", () => {
    const i = input([
      [card("learnt"), learnt(10)],
      [card("young"), learnt(3, 8)],
      [card("relearning"), learnt(3, 30, { phase: "relearning" })],
      [card("suspended"), learnt(10, 30, { suspended: true })],
      [card("paused", "d2", "S100", true), learnt(10)],
      [card("new"), newCardState()],
    ]);
    expect(checkRound(i)).toEqual(["learnt"]);
    expect(checkOverview(i).learnt).toBe(1);
  });

  it("skips cards rated or buried today, so a second check goes on where the first stopped", () => {
    const i = input([
      [card("checked"), learnt(0)],
      [card("buried"), learnt(10, 30, { buriedDay: TODAY })],
      [card("open"), learnt(10)],
    ]);
    expect(checkRound(i)).toEqual(["open"]);
    expect(checkOverview(i)).toEqual({ learnt: 3, open: 1, shaky: 0 });
  });

  it("narrows to a module or a deck", () => {
    const entries: [PlanCard, CardState][] = [
      [card("a", "d1", "S100"), learnt(10)],
      [card("b", "d2", "S100"), learnt(11)],
      [card("c", "d3", "B110"), learnt(12)],
    ];
    expect(checkRound(input(entries, { kind: "limitKey", key: "S100" }))).toEqual(["b", "a"]);
    expect(checkRound(input(entries, { kind: "deck", deckId: "d3" }))).toEqual(["c"]);
  });

  it("counts the open cards below 90 % recall as shaky", () => {
    const i = input([
      [card("shaky"), learnt(40, 25)],
      [card("sure"), learnt(5, 60)],
    ]);
    expect(checkOverview(i)).toEqual({ learnt: 2, open: 2, shaky: 1 });
  });

  it("orders ties the same way on every call of a day", () => {
    const entries: [PlanCard, CardState][] = Array.from({ length: 8 }, (_, n) => [card(`k${n}`), learnt(10)]);
    expect(checkRound(input(entries))).toEqual(checkRound(input([...entries].reverse())));
  });
});
