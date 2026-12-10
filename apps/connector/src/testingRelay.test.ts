/**
 * The Miniflare world's clock starts at the fake's time of day, whatever the real time: the suites' days then turn where they do
 * on the fake. At the real time, a run near midnight UTC would cross it between a step and its check.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DAY_MS, FAKE_START } from "@studium-autopilot/relay/testing";
import { miniflareWorld, worldStart, type MiniflareWorld } from "./testingRelay";

const FAKE_TIME = FAKE_START % DAY_MS;

describe("the Miniflare world's start", () => {
  it("is the last moment at or before the real time with the fake's time of day", () => {
    const day = Date.UTC(2026, 11, 4);
    expect(worldStart(day + DAY_MS - 100)).toBe(day + FAKE_TIME);
    expect(worldStart(day)).toBe(day - DAY_MS + FAKE_TIME);
    expect(worldStart(day + FAKE_TIME)).toBe(day + FAKE_TIME);
    expect(worldStart(day + FAKE_TIME - 1)).toBe(day - DAY_MS + FAKE_TIME);
    expect(worldStart(FAKE_START - 1)).toBe(FAKE_START - DAY_MS);
  });

  describe("a world", () => {
    let world: MiniflareWorld;
    beforeAll(async () => void (world = await miniflareWorld()), 120_000);
    afterAll(() => world?.dispose?.());

    it("starts there, at most a day before the real time, and moves only when the test moves it", () => {
      const start = world.now();
      expect(start % DAY_MS).toBe(FAKE_TIME);
      expect(Date.now() - start).toBeGreaterThanOrEqual(0);
      expect(Date.now() - start).toBeLessThan(DAY_MS);
      world.advance(DAY_MS - FAKE_TIME);
      expect(world.now()).toBe(start + DAY_MS - FAKE_TIME);
    });
  });
});
