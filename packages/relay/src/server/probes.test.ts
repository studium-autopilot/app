/**
 * The checks of unknown credentials past the unauthenticated budget (`probes.ts`): at most `perMinute` a minute, a credential that
 * passed before always, and a new minute starts afresh.
 */
import { describe, expect, it } from "vitest";
import { AUTH_PROBES, authProbes } from "./probes";

describe("the checks of unknown credentials", () => {
  it("allows perMinute misses a minute, a known credential always, and the next minute again", () => {
    const probes = authProbes();
    const t0 = 1_000_000;
    probes.settled("space.device", true, t0);
    for (let i = 0; i < AUTH_PROBES.perMinute; i++) {
      expect(probes.allowed(`forged.${i}`, t0)).toBe(true);
      probes.settled(`forged.${i}`, false, t0);
    }
    expect(probes.allowed("forged.next", t0 + 1_000)).toBe(false);
    expect(probes.allowed("space.device", t0 + 1_000)).toBe(true);
    expect(probes.windowEnds()).toBe(t0 + AUTH_PROBES.windowMs);
    expect(probes.allowed("forged.next", t0 + AUTH_PROBES.windowMs)).toBe(true);
  });

  it("starts a new minute when the clock went back", () => {
    const probes = authProbes();
    for (let i = 0; i < AUTH_PROBES.perMinute; i++) probes.settled(`forged.${i}`, false, 5_000_000);
    expect(probes.allowed("forged.next", 5_000_000)).toBe(false);
    expect(probes.allowed("forged.next", 4_000_000)).toBe(true);
  });
});
