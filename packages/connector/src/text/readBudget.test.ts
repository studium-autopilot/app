import { describe, expect, it } from "vitest";
import { R2_READS_PER_DAY, READ_BLOCK, READS_PER_CALL, readBudget, readsAgainIn } from "./readBudget";
import { MAX_SHARDS_OPENED } from "./textIndex";

const DAY_MS = 86_400_000;
const NOON = Date.UTC(2026, 10, 29, 12);

/** The store's count as the D1 statement keeps it: a day's reads never past `max`. */
function counted() {
  const days = new Map<number, number>();
  let asked = 0;
  return {
    days,
    asked: () => asked,
    async reserveReads(day: number, reads: number, max: number) {
      asked++;
      const now = days.get(day) ?? 0;
      if (now + reads > max) return false;
      days.set(day, now + reads);
      return true;
    },
  };
}

describe("R2's reads of everyone together", () => {
  it("stay within the free tier's 10 million a month over 31 days at the cap, a call at most a search's reads", () => {
    expect(31 * R2_READS_PER_DAY).toBeLessThan(10_000_000);
    expect(READS_PER_CALL).toBe(1 + MAX_SHARDS_OPENED);
  });

  it("are taken from the store a block at a time, one call's worth each, and none once the day's are spent", async () => {
    const store = counted();
    const budget = readBudget();
    for (let call = 0; call < 10; call++) expect(await budget.take(store, NOON)).toBe(true);
    expect([store.asked(), store.days.get(Math.floor(NOON / DAY_MS))]).toEqual([2, 2 * READ_BLOCK]);
    store.days.set(Math.floor(NOON / DAY_MS), R2_READS_PER_DAY - READ_BLOCK + 1);
    expect(await budget.take(store, NOON)).toBe(false);
    // Another isolate, the same: the count is the store's.
    expect(await readBudget().take(store, NOON)).toBe(false);
  });

  it("count from zero on the next UTC day, and say how long until then", async () => {
    const store = counted();
    store.days.set(Math.floor(NOON / DAY_MS), R2_READS_PER_DAY);
    const budget = readBudget();
    expect(await budget.take(store, NOON)).toBe(false);
    expect(readsAgainIn(NOON)).toBe(12 * 3600);
    expect(await budget.take(store, NOON + 12 * 3_600_000)).toBe(true);
  });

  it("of isolates asking at once, never take past the cap", async () => {
    const store = counted();
    const day = Math.floor(NOON / DAY_MS);
    store.days.set(day, R2_READS_PER_DAY - 3 * READ_BLOCK);
    const taken = await Promise.all(Array.from({ length: 10 }, () => readBudget().take(store, NOON)));
    expect(taken.filter(Boolean)).toHaveLength(3);
    expect(store.days.get(day)).toBe(R2_READS_PER_DAY);
  });
});
