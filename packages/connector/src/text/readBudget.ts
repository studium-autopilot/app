/**
 * R2's reads for everyone together (docs/connector.md › Document text › R2's free tier): R2 bills reads past 10 million a month
 * and has no spending cap, so the store counts them per UTC day in D1, by the statement that writes, and a text call that would pass
 * `R2_READS_PER_DAY` reads nothing. 31 days at the cap stay within the free tier, wherever Cloudflare's billing month begins.
 * Each call takes the most it can read (`READS_PER_CALL`); an isolate takes them from the store `READ_BLOCK` at a time, so the
 * count costs one D1 row per five calls. What an isolate took and didn't use is lost: the count only ever says more than R2 read.
 */
import type { TextStore } from "../store";

/** 31 × 300,000 = 9.3 million, under the free tier's 10 million a month. */
export const R2_READS_PER_DAY = 300_000;
/** The head, then at most 4 shards (`MAX_SHARDS_OPENED`) or 2 parts. */
export const READS_PER_CALL = 5;
/** Five calls' reads per D1 row: at the cap 12,000 rows a day. */
export const READ_BLOCK = 5 * READS_PER_CALL;
const DAY_MS = 86_400_000;

export interface ReadBudget {
  /** Takes one call's reads; false when the day's are spent, everyone's together. */
  take(store: Pick<TextStore, "reserveReads">, now: number): Promise<boolean>;
}

/** The seconds until the next UTC day, when the reads count from zero again. */
export const readsAgainIn = (now: number): number => Math.max(1, Math.ceil((DAY_MS - (now % DAY_MS)) / 1000));

/** The isolate's share of the day's reads. */
export function readBudget(): ReadBudget {
  let day = -1;
  let left = 0;
  return {
    async take(store, now) {
      const today = Math.floor(now / DAY_MS);
      if (today !== day) {
        day = today;
        left = 0;
      }
      if (left < READS_PER_CALL) {
        if (!(await store.reserveReads(today, READ_BLOCK, R2_READS_PER_DAY))) return false;
        // The day turned while it asked: this call spends what it took for its own day, the rest is lost with it.
        if (day !== today) return true;
        left += READ_BLOCK;
      }
      left -= READS_PER_CALL;
      return true;
    },
  };
}
