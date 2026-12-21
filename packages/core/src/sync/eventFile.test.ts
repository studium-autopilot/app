import { describe, expect, it } from "vitest";
import { createClock, stampEvent, type DeviceClock } from "../learning/clock";
import type { EventBody, LearningEvent } from "../learning/events";
import { optionsChangedFrom, withOptions } from "../learning/options";
import {
  decodeEventFile,
  encodeEventFile,
  eventFileName,
  eventMonth,
  eventMonthSpan,
  monthOfEventFile,
} from "./eventFile";

const noTag = () => 0;
const MIN = 60_000;
const T0 = Date.UTC(2026, 9, 30, 12, 0);

function stamp(name: string, now: number, body: EventBody): LearningEvent {
  const clock: DeviceClock = createClock(name);
  return stampEvent(clock, now, body, noTag).event;
}

describe("event files", () => {
  it("names months and spans by Berlin midnight across winter/summer time", () => {
    expect(eventMonth(Date.UTC(2026, 9, 31, 23, 30))).toBe("2026-11");
    expect(eventFileName("2026-11")).toBe("learning-2026-11.jsonl");
    expect(monthOfEventFile("learning-2026-11.jsonl")).toBe("2026-11");
    expect(monthOfEventFile("state.json")).toBeNull();
    expect(eventMonthSpan("2026-11")).toEqual({ from: Date.UTC(2026, 9, 31, 23), to: Date.UTC(2026, 10, 30, 23) });
    expect(eventMonthSpan("2026-07").from).toBe(Date.UTC(2026, 5, 30, 22));
  });

  it("round-trips events, counts skipped/altered lines, and detects unreadable or newer versions", () => {
    let clock = createClock("dPhone");
    const next = (t: number, body: EventBody) => {
      const r = stampEvent(clock, t, body, noTag);
      clock = r.clock;
      return r.event;
    };
    const events = [
      next(T0, { kind: "rate", cardId: "k1", rating: 3, durationMs: 4000 }),
      next(T0 + MIN, { kind: "suspend", cardId: "k2" }),
    ];
    const text = encodeEventFile([...events].reverse());
    expect(decodeEventFile(text)).toEqual({ kind: "ok", events, skipped: 0, altered: 0 });
    expect(
      decodeEventFile(
        `${text}not json\n{"id":"dPhone:9","device":"dPhone","seq":9,"t":1,"kind":"star","cardId":"k1"}\n`,
      ),
    ).toEqual({ kind: "ok", events, skipped: 2, altered: 0 });
    expect(decodeEventFile(`{"v":1}\n${JSON.stringify({ ...events[0], durationMs: -5 })}\n`)).toMatchObject({
      kind: "ok",
      skipped: 0,
      altered: 1,
    });
    expect(decodeEventFile("")).toEqual({ kind: "unreadable" });
    expect(decodeEventFile(`{"v":2}\n${JSON.stringify(stamp("dX", 1, { kind: "bury", cardId: "k" }))}\n`)).toEqual({
      kind: "newer",
      version: 2,
    });
  });

  it("reports when another device's options change scheduling", () => {
    const v1 = withOptions([], { desiredRetention: 0.85 }, T0, 0);
    expect(optionsChangedFrom(v1, withOptions(v1, { newTotal: 5 }, T0 + MIN, T0 + MIN))).toBeNull();
    expect(optionsChangedFrom(v1, withOptions(v1, { learningSteps: [5] }, T0 + 10 * MIN, T0 + 5 * MIN))).toBe(
      T0 + 10 * MIN,
    );
  });
});
