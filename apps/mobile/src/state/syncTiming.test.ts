import { describe, expect, it } from "vitest";
import { HURRIED_WITHIN_MS, hurriedTiming, RELAY_TIMING, UPLOADS_KEPT } from "./syncTiming";

const NOW = 1_794_800_000_000;
const together = { connected: true, others: 1, left: 80, leftOn: "2026-11-16" };
const uploads = (n: number, ago = 60_000) => Array.from({ length: n }, () => NOW - ago);
const delay = (live = together, hurried: number[] = []) => hurriedTiming(RELAY_TIMING, live, hurried, NOW).writeDelayMs;

describe("the relay's waits while another device is open", () => {
  it("sends single changes at once, many of them in ever larger batches, never slower than alone", () => {
    const waits = [0, 7, 8, 16, 60].map((n) => delay(together, uploads(n)));
    expect(waits).toEqual([1_500, 1_500, 10_000, 60_000, 60_000]);
    expect(Math.max(...waits)).toBeLessThanOrEqual(RELAY_TIMING.writeDelayMs);
  });

  it("forgets the uploads of an hour ago, and those a clock set back puts into the future", () => {
    expect(delay(together, uploads(30, HURRIED_WITHIN_MS))).toBe(1_500);
    expect(delay(together, uploads(30, -60_000))).toBe(1_500);
  });

  it("keeps the usual waits alone, and with only the day's reserve of uploads left", () => {
    expect(delay({ ...together, others: 0 })).toBe(RELAY_TIMING.writeDelayMs);
    expect(delay({ ...together, left: UPLOADS_KEPT - 1 })).toBe(RELAY_TIMING.writeDelayMs);
  });

  it("hurries again on a new day, whose uploads are its own", () => {
    expect(delay({ ...together, left: UPLOADS_KEPT - 1, leftOn: "2026-11-15" })).toBe(1_500);
  });
});
