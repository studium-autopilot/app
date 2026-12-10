import { describe, expect, it } from "vitest";
import { MAX_CLOCK_SKEW_MS, nextStamp, observeStamp } from "./hybridClock";

const T0 = Date.UTC(2026, 10, 9, 9, 0);

describe("hybrid logical clock", () => {
  it("follows the clock and never repeats or goes back", () => {
    expect(nextStamp(0, T0 + 0.4)).toBe(T0);
    expect(nextStamp(T0, T0)).toBe(T0 + 1);
    // The device clock was set back a minute: stamps keep counting from the last one.
    expect(nextStamp(T0 + 1, T0 - 60_000)).toBe(T0 + 2);
  });

  it("sorts a write after the other device's write it has seen", () => {
    const seen = observeStamp(T0, T0 + 5_000, T0);
    expect(nextStamp(seen, T0)).toBe(T0 + 5_001);
    expect(observeStamp(T0 + 9_000, T0 + 5_000, T0)).toBe(T0 + 9_000);
  });

  it("counts a foreign stamp at most ten minutes ahead", () => {
    const daysAhead = T0 + 3 * 86_400_000;
    expect(observeStamp(T0, daysAhead, T0)).toBe(T0 + MAX_CLOCK_SKEW_MS);
  });
});
