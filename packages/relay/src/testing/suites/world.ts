/**
 * Test support: a relay a behaviour suite runs against, beyond what HTTP shows: its clock, its crons, its bucket's keys and its
 * rows, its counters and other isolates of it. The fake gives one (`fakeRelay`), the Worker's tests another on Miniflare's D1 and R2 (`apps/connector`), so every suite
 * runs on both.
 */
import type { CronBudget, JanitorReport, RelayBucket, RelayValue, SweepReport } from "../../server";
import type { ContractTarget } from "../fake/contract";

export type { CronBudget };

export interface World extends ContractTarget {
  /** Moves the relay's clock: deadlines, days, ages. */
  advance(ms: number): void;
  cron(daily: boolean, budget?: Partial<CronBudget>): Promise<{ janitor: JanitorReport; sweep: SweepReport | null }>;
  /** The bucket's keys, sorted. */
  objects(): Promise<string[]>;
  /** Rows of the relay's database, for what HTTP doesn't show (bookings, counters). */
  rows<T = Record<string, unknown>>(sql: string, ...values: RelayValue[]): Promise<T[]>;
  /** An object put straight into the bucket, as an upload whose Worker died before its confirm leaves one. */
  plant(key: string, bytes: Uint8Array): Promise<void>;
  /** Adds this isolate's counts to the day row now. */
  flush(): Promise<void>;
  /** Another isolate of the same relay: memory of its own (counts, brake), the same database, bucket and clock. */
  isolate(): RelayIsolate;
  /** The brake steps the relay's isolates announced (`RelayDeps.alert`), in order. */
  alerts: { kind: string; numbers: Record<string, number> }[];
  /** Whether its database reports the rows a statement read and wrote (D1 does, sql.js doesn't). */
  countsRows: boolean;
}

/** One isolate: dropping it is its eviction, with whatever it hadn't flushed. */
export interface RelayIsolate {
  fetch(input: string, init?: RequestInit): Promise<Response>;
  flush(): Promise<void>;
}

export interface WorldOptions {
  /** A bucket that takes a body past its deadline, as an R2 that ignored the abort would: the confirm's own guard is all that's left. */
  lateBodies?: boolean;
}

export type StartWorld = (options?: WorldOptions) => Promise<World>;

export const DEFAULT_BUDGET: CronBudget = { statements: 40, rowsWritten: 1_000, sweepPages: 5 };

/** `bucket` as `WorldOptions` asks: with `lateBodies`, every deadline it is given is lifted. */
export function worldBucket(bucket: RelayBucket, options: WorldOptions = {}): RelayBucket {
  if (!options.lateBodies) return bucket;
  return {
    ...bucket,
    put: (key, body, length, version) => bucket.put(key, body, length, version, Number.MAX_SAFE_INTEGER),
  };
}

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;
