import { describe, expect, it } from "vitest";
import type { MealDay } from "@studium-autopilot/uni";
import type { MensaPlanState } from "../state/store";
import { mensaDue, nextPlanState } from "./mensa";

const NOON = Date.UTC(2026, 10, 11, 11, 0);
const MIN = 60_000;
const day = (date: string): MealDay => ({ date, meals: [] });
const state = (patch: Partial<MensaPlanState> = {}): MensaPlanState => ({
  days: [day("2026-11-10"), day("2026-11-11"), day("2026-11-12")],
  skipped: 0,
  fetchedAt: NOON,
  checkedAt: NOON,
  problem: null,
  ...patch,
});

describe("mensaDue", () => {
  it("fetches a canteen never fetched, after 30 minutes, and on a new day", () => {
    expect(mensaDue(undefined, NOON)).toBe(true);
    expect(mensaDue(state(), NOON + 29 * MIN)).toBe(false);
    expect(mensaDue(state(), NOON + 30 * MIN)).toBe(true);
    // 23:50 and 00:05 in Berlin: another day, though only 15 minutes later.
    const lateEvening = Date.UTC(2026, 10, 11, 22, 50);
    expect(mensaDue(state({ checkedAt: lateEvening }), lateEvening + 15 * MIN)).toBe(true);
  });

  it("tries again after a failure as after a success", () => {
    expect(mensaDue(state({ problem: "offline" }), NOON + 10 * MIN)).toBe(false);
  });
});

describe("nextPlanState", () => {
  it("replaces the plan with the fetched one from today on", () => {
    expect(nextPlanState(state(), { kind: "plan", days: [day("2026-11-10"), day("2026-11-13")], skipped: 2 }, NOON + MIN, "2026-11-11")).toEqual({
      days: [day("2026-11-13")],
      skipped: 2,
      fetchedAt: NOON + MIN,
      checkedAt: NOON + MIN,
      problem: null,
    });
  });

  it("keeps the last plan and its time on a failure, and names it", () => {
    expect(nextPlanState(state(), { kind: "unavailable", status: 503 }, NOON + MIN, "2026-11-11")).toEqual({
      days: [day("2026-11-11"), day("2026-11-12")],
      skipped: 0,
      fetchedAt: NOON,
      checkedAt: NOON + MIN,
      problem: "unavailable",
    });
    expect(nextPlanState(undefined, { kind: "unrecognised" }, NOON, "2026-11-11")).toMatchObject({ days: [], fetchedAt: null, problem: "unrecognised" });
  });
});
