import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { MAX_CLOCK_SKEW_MS } from "../time/hybridClock";
import { createClock, observeEvents, stampEvent, type DeviceClock } from "./clock";
import { decodeEvent, sortEvents, type EventBody, type LearningEvent } from "./events";
import { withOptions } from "./options";
import { replay } from "./replay";

const noTag = () => 0;
const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 1, 9, 0);

function device(name: string) {
  let clock: DeviceClock = createClock(name);
  return (now: number, body: EventBody): LearningEvent => {
    const r = stampEvent(clock, now, body, noTag);
    clock = r.clock;
    return r.event;
  };
}
const rate = (cardId: string, rating: 1 | 2 | 3 | 4) => ({ kind: "rate" as const, cardId, rating, durationMs: 4000 });

describe("replay and cross-device merge", () => {
  it("replays ratings, suspend, reset, and versioned options deterministically", () => {
    const a = device("iphone");
    const events = [
      a(T0, rate("a", 3)),
      a(T0 + 10 * MIN, rate("a", 3)),
      a(T0 + 2 * DAY, rate("c", 3)),
      a(T0 + 2 * DAY + MIN, { kind: "suspend", cardId: "c" }),
      a(T0 + 3 * DAY, rate("d", 3)),
      a(T0 + 3 * DAY + MIN, { kind: "reset", cardId: "d" }),
    ];
    const r = replay(events);
    expect([
      r.states.get("a")?.phase,
      r.states.get("a")?.reps,
      r.states.get("c")?.suspended,
      r.states.get("d")?.phase,
    ]).toEqual(["review", 2, true, "new"]);

    const vEvents = [a(T0, rate("v", 3)), a(T0 + 10 * MIN, rate("v", 3)), a(T0 + 3 * DAY, rate("v", 3))];
    const versions = withOptions([], { desiredRetention: 0.8 }, T0 + DAY, vEvents[1]!.t);
    expect(replay(vEvents, undefined, versions).states.get("v")!.intervalDays).toBeGreaterThan(
      replay(vEvents).states.get("v")!.intervalDays,
    );
  });

  it("converges regardless of arrival order, duplicates, equal-time ties, or cross-device undo", () => {
    const phone = device("iphone");
    const pad = device("ipad");
    const events: LearningEvent[] = [];
    for (let i = 0; i < 12; i++)
      events.push(
        (i % 2 ? phone : pad)(T0 + i * 7 * 3_600_000, rate(`k${i % 3}`, (((i * 7) % 4) + 1) as 1 | 2 | 3 | 4)),
      );
    const shuffled = [...events].sort((a, b) => seededUnit(a.id) - seededUnit(b.id));
    expect(replay([...shuffled, ...events.slice(0, 4)])).toEqual(replay(events));

    const rated = phone(T0, rate("u", 4));
    const undo = pad(T0 + MIN, { kind: "undo", target: rated.id });
    expect(replay([undo, rated]).states.has("u")).toBe(false);
    expect(replay([rated, undo, pad(T0 + 2 * MIN, { kind: "undo", target: undo.id })]).states.has("u")).toBe(false);
  });

  it("stamps hybrid logical clocks with skew cap and rejects malformed foreign events", () => {
    const one = stampEvent(createClock("iphone"), T0, rate("k", 3), noTag);
    const two = stampEvent(one.clock, T0 - 5000, rate("k", 3), noTag);
    expect([one.event.id, two.event.t]).toEqual(["iphone:0.00000000", T0 + 1]);
    expect(observeEvents(two.clock, [{ id: "ipad:10", device: "ipad", seq: 10, t: T0 + 3 * DAY }], T0).lastT).toBe(
      T0 + MAX_CLOCK_SKEW_MS,
    );

    const ok = {
      id: "ipad:3",
      device: "ipad",
      seq: 3,
      t: T0,
      kind: "rate",
      cardId: "k1",
      rating: 3,
      durationMs: 999_999,
    };
    expect(decodeEvent(ok)).toEqual({ ok: true, event: { ...ok, durationMs: 60_000 } });
    expect(decodeEvent({ ...ok, id: "ipad:4" })).toEqual({ ok: false, reason: "id" });
    expect(decodeEvent({ ...ok, rating: 5 })).toEqual({ ok: false, reason: "shape" });
    expect(sortEvents([one.event, two.event, one.event])).toHaveLength(2);
  });
});
