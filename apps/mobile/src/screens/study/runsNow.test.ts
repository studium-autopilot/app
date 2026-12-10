import { describe, expect, it } from "vitest";
import { runsNow } from "./runsNow";

describe("a class that is running", () => {
  const today = "2026-11-30";

  it("runs from its first minute until its end", () => {
    expect(runsNow(today, 495, 585, today, 494)).toBe(false);
    expect(runsNow(today, 495, 585, today, 495)).toBe(true);
    expect(runsNow(today, 495, 585, today, 540)).toBe(true);
    expect(runsNow(today, 495, 585, today, 585)).toBe(false);
  });

  it("never on another day", () => {
    expect(runsNow("2026-12-07", 495, 585, today, 540)).toBe(false);
    expect(runsNow("2026-11-29", 495, 585, today, 540)).toBe(false);
  });
});
