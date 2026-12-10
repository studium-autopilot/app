import { describe, expect, it } from "vitest";
import { seededUnit } from "../hash";
import { createClock, observeEvents, stampEvent, type DeviceClock } from "../learning/clock";
import type { EventBody, LearningEvent } from "../learning/events";
import { optionsChangedFrom, withOptions } from "../learning/options";
import { replay, touchedCards } from "../learning/replay";
import { decodeEventFile, encodeEventFile, eventFileName, eventMonth, eventMonthSpan, monthOfEventFile } from "./eventFile";

/** A tag of zeros: these tests read ids, not what keeps two devices' ids apart. */
const noTag = () => 0;

const MIN = 60_000;
const T0 = Date.UTC(2026, 9, 30, 12, 0);

function device(name: string) {
  let clock: DeviceClock = createClock(name);
  return {
    stamp(now: number, body: EventBody): LearningEvent {
      const r = stampEvent(clock, now, body, noTag);
      clock = r.clock;
      return r.event;
    },
    observe(events: readonly LearningEvent[], now: number) {
      clock = observeEvents(clock, events, now);
    },
  };
}

describe("event files", () => {
  it("name a month by Berlin time, and read only their own names", () => {
    // 31 Oct 23:30 UTC is 1 Nov 00:30 in Berlin.
    expect(eventMonth(Date.UTC(2026, 9, 31, 23, 30))).toBe("2026-11");
    expect(eventFileName("2026-11")).toBe("learning-2026-11.jsonl");
    expect(monthOfEventFile("learning-2026-11.jsonl")).toBe("2026-11");
    expect(monthOfEventFile("state.json")).toBeNull();
    expect(monthOfEventFile("learning-2026-11.jsonl.icloud")).toBeNull();
  });

  it("cover a month from its first Berlin midnight to the next, across the year's end", () => {
    expect(eventMonthSpan("2026-11")).toEqual({ from: Date.UTC(2026, 9, 31, 23), to: Date.UTC(2026, 10, 30, 23) });
    expect(eventMonthSpan("2026-12").to).toBe(Date.UTC(2026, 11, 31, 23));
    // Summer time: midnight is 22:00 UTC.
    expect(eventMonthSpan("2026-07").from).toBe(Date.UTC(2026, 5, 30, 22));
    const { from, to } = eventMonthSpan("2026-11");
    expect([eventMonth(from - 1), eventMonth(from), eventMonth(to - 1), eventMonth(to)]).toEqual(["2026-10", "2026-11", "2026-11", "2026-12"]);
  });

  it("read back what they wrote, and skip lines that aren't events", () => {
    const phone = device("dPhone");
    const events = [
      phone.stamp(T0, { kind: "rate", cardId: "k1", rating: 3, durationMs: 4000 }),
      phone.stamp(T0 + MIN, { kind: "suspend", cardId: "k2" }),
      phone.stamp(T0 + 2 * MIN, { kind: "undo", target: "dPhone:0" }),
    ];
    const text = encodeEventFile([...events].reverse());
    expect(text.split("\n")[0]).toBe('{"v":1}');
    expect(decodeEventFile(text)).toEqual({ kind: "ok", events, skipped: 0, altered: 0 });
    const damaged = `${text}{"id":"dX:1","device":"dX","seq":2,"t":1,"kind":"bury","cardId":"k"}\nnot json\n{"cut off":\n`;
    expect(decodeEventFile(damaged)).toEqual({ kind: "ok", events, skipped: 3, altered: 0 });
    // A kind only a newer app knows, in a file older apps can still read: skipped and counted, the rest read.
    const star = '{"id":"dPhone:9","device":"dPhone","seq":9,"t":1,"kind":"star","cardId":"k1"}';
    expect(decodeEventFile(`${text}${star}\n`)).toEqual({ kind: "ok", events, skipped: 1, altered: 0 });
  });

  it("count a line kept whose event differs from it in a key or value: a field dropped, a value clamped, a default added", () => {
    const phone = device("dPhone");
    const rate = phone.stamp(T0, { kind: "rate", cardId: "k1", rating: 3, durationMs: 4000 });
    const line = (fields: Record<string, unknown>) => `{"v":1}\n${JSON.stringify(fields)}\n`;
    // Key order and spacing aren't the event's: the same keys and values read whole.
    const reordered = `{"v":1}\n${JSON.stringify(Object.fromEntries(Object.entries(rate).reverse()))}\n`;
    expect(decodeEventFile(reordered)).toEqual({ kind: "ok", events: [rate], skipped: 0, altered: 0 });
    const withoutDuration = Object.fromEntries(Object.entries(rate).filter(([key]) => key !== "durationMs"));
    for (const fields of [{ ...rate, stars: 2 }, { ...rate, durationMs: -5 }, { ...rate, durationMs: 4000.4 }, withoutDuration]) {
      const decoded = decodeEventFile(line(fields));
      expect(decoded, JSON.stringify(fields)).toMatchObject({ kind: "ok", skipped: 0, altered: 1 });
    }
  });

  it("say when a file isn't one, and when a newer app changed the format", () => {
    expect(decodeEventFile("")).toEqual({ kind: "unreadable" });
    expect(decodeEventFile("\n\n")).toEqual({ kind: "unreadable" });
    // Events without the format's first line, a line that isn't one, a version that can't be one.
    const line = '{"id":"dX:0","device":"dX","seq":0,"t":1,"kind":"bury","cardId":"k"}';
    for (const first of [line, "not json", "[1]", "null", '{"v":"1"}', '{"v":0}', '{"v":1.5}', '{"w":1}']) {
      expect(decodeEventFile(`${first}\n${line}\n`)).toEqual({ kind: "unreadable" });
    }
    expect(decodeEventFile(`{"v":2}\n${line}\n`)).toEqual({ kind: "newer", version: 2 });
    // A first line that only adds keeps the file readable for this app.
    expect(decodeEventFile(`{"v":1,"device":"dX"}\n${line}\n`)).toMatchObject({ kind: "ok", skipped: 0, events: [{ id: "dX:0" }] });
    expect(decodeEventFile('{"v":1}\n')).toEqual({ kind: "ok", events: [], skipped: 0, altered: 0 });
  });

  it("go into the month of their time in Berlin", () => {
    const phone = device("dPhone");
    const october = phone.stamp(T0, { kind: "bury", cardId: "k1" });
    const november = phone.stamp(T0 + 3 * 86_400_000, { kind: "bury", cardId: "k1" });
    expect([eventMonth(october.t), eventMonth(november.t)]).toEqual(["2026-10", "2026-11"]);
  });
});

/** Ratings, actions and undos on three devices that learn the same cards apart and meet now and then. */
function randomLogs(seed: string): LearningEvent[][] {
  const pick = (part: string, n: number) => Math.floor(seededUnit(`${seed}:${part}`) * n);
  const devices = ["dA", "dB", "dC"].map(device);
  const logs: LearningEvent[][] = [[], [], []];
  for (let i = 0; i < 60; i++) {
    const d = pick(`d${i}`, 3);
    const now = T0 + i * 7 * MIN + pick(`skew${i}`, 3) * MIN;
    const card = `k${pick(`c${i}`, 5)}`;
    const roll = pick(`r${i}`, 10);
    const own = logs[d]!;
    const lastRate = [...own].reverse().find((e) => e.kind === "rate");
    const body: EventBody =
      roll < 6 ? { kind: "rate", cardId: card, rating: (1 + pick(`g${i}`, 4)) as 1 | 2 | 3 | 4, durationMs: 3000 }
        : roll < 8 && lastRate ? { kind: "undo", target: lastRate.id }
          : { kind: (["suspend", "unsuspend", "bury", "reset"] as const)[pick(`a${i}`, 4)]!, cardId: card };
    own.push(devices[d]!.stamp(now, body));
    // Sometimes a device has read another's file before it goes on.
    if (pick(`meet${i}`, 5) === 0) devices[d]!.observe(logs[(d + 1) % 3]!, now);
  }
  return logs;
}

describe("event merge (property tests over 200 random logs)", () => {
  it("gives every device the full replay's states, whatever order the files arrive in and however often", () => {
    for (let n = 0; n < 200; n++) {
      const logs = randomLogs(`log${n}`);
      const all = logs.flat();
      const versions = withOptions([], { learningSteps: [1, 10, 60] }, T0 + 100 * MIN, T0 + 100 * MIN);
      const full = replay(all, undefined, versions);
      const order = [0, 1, 2, 1, 0].map((i) => (i + n) % 3);
      // A device that holds a set of events and its cached states, taking in one file after another.
      let held: LearningEvent[] = [];
      const states = new Map(replay([], undefined, versions).states);
      for (const index of order) {
        const known = new Set(held.map((e) => e.id));
        const fresh = logs[index]!.filter((e) => !known.has(e.id));
        held = [...held, ...fresh];
        const cardOf = (id: string) => {
          const target = held.find((e) => e.id === id);
          return target && target.kind !== "undo" ? target.cardId : null;
        };
        const cards = touchedCards(fresh, cardOf);
        for (const [card, state] of replay(held, cards, versions).states) states.set(card, state);
      }
      for (const [card, state] of full.states) expect(states.get(card)).toEqual(state);
    }
  });
});

describe("options changed by another device", () => {
  const v1 = withOptions([], { desiredRetention: 0.85 }, T0, 0);
  it("is null when only limits or the goal differ", () => {
    expect(optionsChangedFrom(v1, withOptions(v1, { newTotal: 5, dailyGoal: 10 }, T0 + MIN, T0 + MIN))).toBeNull();
    expect(optionsChangedFrom([], [])).toBeNull();
  });

  it("is the start of the first version that schedules differently", () => {
    const later = withOptions(v1, { learningSteps: [5] }, T0 + 10 * MIN, T0 + 5 * MIN);
    expect(optionsChangedFrom(v1, later)).toBe(T0 + 10 * MIN);
    expect(optionsChangedFrom(later, v1)).toBe(T0 + 10 * MIN);
    // A first version against the defaults differs from its own start, which may lie before every event.
    expect(optionsChangedFrom([], v1)).toBe(v1[0]!.from);
  });
});
