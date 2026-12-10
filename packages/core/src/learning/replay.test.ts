import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { threadCpu } from "../testing/threadCpu";
import { MAX_CLOCK_SKEW_MS } from "../time/hybridClock";
import { createClock, observeEvents, stampEvent, type DeviceClock } from "./clock";
import { decodeEvent, sortEvents, type CardEvent, type EventBody, type LearningEvent } from "./events";
import { withOptions } from "./options";
import { applyCardEvent, replay, type ReplayResult } from "./replay";

/** A tag of zeros: these tests read ids, not what keeps two devices' ids apart. */
const noTag = () => 0;

const MIN = 60_000;
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 1, 9, 0);

/** A device that stamps events in order. */
function device(name: string) {
  let clock: DeviceClock = createClock(name);
  return (now: number, body: EventBody): LearningEvent => {
    const r = stampEvent(clock, now, body, noTag);
    clock = r.clock;
    return r.event;
  };
}
const rate = (cardId: string, rating: 1 | 2 | 3 | 4, durationMs = 4000) => ({ kind: "rate" as const, cardId, rating, durationMs });
/** The cache as the app keeps it: each event applied as it happens. */
function live(events: readonly LearningEvent[], cache: ReplayResult = { states: new Map(), reviews: [] }): ReplayResult {
  const states = new Map(cache.states);
  const reviews = [...cache.reviews];
  for (const event of events as CardEvent[]) {
    const step = applyCardEvent(states.get(event.cardId), event);
    states.set(event.cardId, step.state);
    if (step.review) reviews.push(step.review);
  }
  return { states, reviews };
}
const shuffle = <T>(list: readonly T[], seed: string) =>
  list.map((item, i) => ({ item, key: seededUnit(`${seed}:${i}`) })).sort((a, b) => a.key - b.key).map((x) => x.item);

describe("replay", () => {
  it("computes states, actions and the review log", () => {
    const a = device("iphone");
    const events = [
      a(T0, rate("a", 3)), a(T0 + 10 * MIN, rate("a", 3)),
      a(T0 + DAY, rate("b", 4)),
      a(T0 + 2 * DAY, rate("c", 3)), a(T0 + 2 * DAY + MIN, { kind: "suspend", cardId: "c" }),
      a(T0 + 3 * DAY, rate("d", 3)), a(T0 + 3 * DAY + MIN, { kind: "reset", cardId: "d" }),
    ];
    const r = replay(events);
    expect([r.states.get("a")?.phase, r.states.get("a")?.reps, r.states.get("b")?.phase]).toEqual(["review", 2, "review"]);
    expect([r.states.get("c")?.suspended, r.states.get("d")?.phase]).toEqual([true, "new"]);
    expect(r.reviews.map((x) => x.phaseBefore)).toEqual(["new", "learning", "new", "new", "new"]);
    expect(r.reviews[1]?.intervalAfter).toBeGreaterThanOrEqual(1);
  });

  it("marks a leech at the 8th lapse and clears it on request", () => {
    const a = device("iphone");
    const events = [a(T0, rate("x", 4))];
    let t = T0;
    for (let i = 0; i < 8; i++) {
      t += 40 * DAY;
      events.push(a(t, rate("x", 1)), a(t + 10 * MIN, rate("x", 3)));
    }
    const leech = replay(events).states.get("x");
    expect([leech?.lapses, leech?.leech, leech?.suspended]).toEqual([8, true, false]);
    const cleared = [...events, a(t + DAY, { kind: "unsuspend", cardId: "x" })];
    expect(replay(cleared).states.get("x")?.leech).toBe(false);
  });
});

describe("merge across devices", () => {
  const phone = device("iphone");
  const pad = device("ipad");
  const events: LearningEvent[] = [];
  for (let i = 0; i < 30; i++) {
    const t = T0 + i * 7 * 3_600_000;
    events.push((i % 2 ? phone : pad)(t, rate(`k${i % 4}`, ((i * 7) % 4 + 1) as 1 | 2 | 3 | 4)));
  }

  it("gives the same states in any arrival order, with duplicates", () => {
    const reference = replay(events);
    for (const seed of ["a", "b", "c"]) {
      const delivered = [...shuffle(events, seed), ...events.slice(0, 10)];
      expect(replay(delivered)).toEqual(reference);
    }
  });

  it("orders events with the same time by device, then sequence", () => {
    const x = device("aaa")(T0, rate("tie", 1));
    const y = device("bbb")(T0, rate("tie", 4));
    expect(sortEvents([y, x]).map((e) => e.device)).toEqual(["aaa", "bbb"]);
    expect(replay([y, x]).states.get("tie")).toEqual(replay([x, y]).states.get("tie"));
    expect(replay([x, y]).states.get("tie")?.phase).toBe("review");
  });

  it("converges when each device applies its own events live and replays the cards the other's events touch", () => {
    const own = (name: string) => events.filter((e) => e.device === name);
    const simulate = (first: string, second: string) => {
      const cache = live(own(first));
      const touched = new Set(own(second).map((e) => (e as CardEvent).cardId));
      return new Map([...cache.states, ...replay(events, touched).states]);
    };
    const full = replay(events).states;
    expect(simulate("iphone", "ipad")).toEqual(full);
    expect(simulate("ipad", "iphone")).toEqual(full);
  });

  it("undoes across devices: a tombstone wins wherever it arrives, before or after its target", () => {
    const a = device("iphone");
    const b = device("ipad");
    const rated = a(T0, rate("u", 4));
    const undo = b(T0 + MIN, { kind: "undo", target: rated.id });
    expect(replay([rated, undo]).states.has("u")).toBe(false);
    expect(replay([rated, undo], new Set(["u"])).states.get("u")?.phase).toBe("new");
    expect(replay([undo, rated]).reviews).toEqual([]);
    // An undo can't be undone
    const again = b(T0 + 2 * MIN, { kind: "undo", target: undo.id });
    expect(replay([rated, undo, again]).states.has("u")).toBe(false);
  });
});

describe("events and the device clock", () => {
  it("stamps ids device:seq.tag with a hybrid logical clock", () => {
    let clock = createClock("iphone");
    const one = stampEvent(clock, T0, rate("k", 3), noTag);
    clock = one.clock;
    const two = stampEvent(clock, T0 - 5000, rate("k", 3), noTag);
    expect([one.event.id, two.event.id, two.event.t]).toEqual(["iphone:0.00000000", "iphone:1.00000000", T0 + 1]);
    const foreign = { id: "ipad:9", device: "ipad", seq: 9, t: T0 + 60_000 };
    expect(stampEvent(observeEvents(two.clock, [foreign], T0), T0, rate("k", 3), noTag).event.t).toBe(T0 + 60_001);
    const broken = { id: "ipad:10", device: "ipad", seq: 10, t: T0 + 3 * DAY };
    expect(observeEvents(clock, [broken], T0).lastT).toBe(T0 + MAX_CLOCK_SKEW_MS);
    expect(observeEvents(createClock("iphone"), [one.event, two.event], T0).nextSeq).toBe(2);
  });

  it("decodes events from other devices and rejects malformed ones", () => {
    const ok = { id: "ipad:3", device: "ipad", seq: 3, t: T0, kind: "rate", cardId: "k1", rating: 3, durationMs: 999_999 };
    expect(decodeEvent(ok)).toEqual({ ok: true, event: { ...ok, durationMs: 60_000 } });
    expect(decodeEvent({ ...ok, id: "ipad:4" })).toEqual({ ok: false, reason: "id" });
    expect(decodeEvent({ ...ok, rating: 5 })).toEqual({ ok: false, reason: "shape" });
    expect(decodeEvent({ ...ok, kind: "delete" })).toEqual({ ok: false, reason: "shape" });
    expect(decodeEvent({ ...ok, device: "i:pad", id: "i:pad:3" })).toEqual({ ok: false, reason: "shape" });
    expect(decodeEvent("{}")).toEqual({ ok: false, reason: "shape" });
    expect(decodeEvent({ id: "ipad:5", device: "ipad", seq: 5, t: T0, kind: "options", options: {} })).toEqual({ ok: false, reason: "shape" });
    expect(decodeEvent({ id: "ipad:6", device: "ipad", seq: 6, t: T0, kind: "suspend", cardId: "k1" })).toMatchObject({ ok: true });
  });

  it("gives two devices with one id and one log different ids for their next events, and orders them alike", () => {
    // A database that moved to another iPhone with the app's container: both number on from the same seq.
    const held = createClock("dPhone");
    const random = (seed: string) => {
      let n = 0;
      return () => seededUnit(`${seed}${n++}`);
    };
    const old = stampEvent(held, T0, rate("k1", 3), random("old"));
    const moved = stampEvent(held, T0, rate("k2", 1), random("new"));
    expect([old.event.seq, moved.event.seq]).toEqual([0, 0]);
    expect(old.event.id).not.toBe(moved.event.id);
    expect(sortEvents([old.event, moved.event]).map((event) => event.id)).toEqual(sortEvents([moved.event, old.event]).map((event) => event.id));
    expect(sortEvents([old.event, moved.event, old.event])).toHaveLength(2);
    for (const event of [old.event, moved.event]) expect(decodeEvent(event)).toEqual({ ok: true, event });
  });

  it("takes an id with a tag of 8 base-36 characters, or none, and nothing else", () => {
    const event = { device: "ipad", seq: 3, t: T0, kind: "suspend", cardId: "k1" };
    const results = ["ipad:3", "ipad:3.a1b2c3d4", "ipad:3.A1B2C3D4", "ipad:3.a1b2c3", "ipad:3.a1b2c3d4e", "ipad:3.", "ipad:30.a1b2c3d4", "ipad:3.a1b2c3d4.x"].map(
      (id) => decodeEvent({ ...event, id }).ok,
    );
    expect(results).toEqual([true, true, false, false, false, false, false, false]);
    const target = `${"d".repeat(64)}:${Number.MAX_SAFE_INTEGER}.a1b2c3d4`;
    expect(decodeEvent({ id: "ipad:4", device: "ipad", seq: 4, t: T0, kind: "undo", target })).toMatchObject({ ok: true });
  });
});

describe("options", () => {
  it("schedules each event with the options of its time, so a change moves no cached state", () => {
    const a = device("iphone");
    const events = [a(T0, rate("v", 3)), a(T0 + 10 * MIN, rate("v", 3)), a(T0 + 3 * DAY, rate("v", 3))];
    const versions = withOptions([], { desiredRetention: 0.8 }, T0 + DAY, events[1]!.t);
    expect(replay(events.slice(0, 2), undefined, versions)).toEqual(replay(events.slice(0, 2)));
    // The third rating is scheduled for 80 % recall: a longer interval than for 90 %.
    expect(replay(events, undefined, versions).states.get("v")!.intervalDays).toBeGreaterThan(replay(events).states.get("v")!.intervalDays);
  });
});

describe("performance", () => {
  it("replays 20,000 events quickly and matches applying them one by one", () => {
    const devices = [device("iphone"), device("ipad")];
    const events: LearningEvent[] = [];
    for (let i = 0; i < 20_000; i++) {
      const card = `k${i % 400}`;
      const t = T0 + Math.floor(i / 400) * 2 * DAY + (i % 400) * 1000;
      const roll = seededUnit(`p${i}`);
      events.push(devices[i % 2]!(t, rate(card, roll < 0.1 ? 1 : roll < 0.2 ? 2 : roll < 0.95 ? 3 : 4)));
    }
    const delivered = shuffle(events, "perf");
    const { result: full, ms } = threadCpu(() => replay(delivered));
    expect(full.reviews).toHaveLength(20_000);
    // About 110 ms in Node. The bound only catches quadratic growth (seconds), so a busy machine or CI runner doesn't fail it.
    expect(ms).toBeLessThan(3000);
    expect(live(sortEvents(events)).states).toEqual(full.states);
  });
});
