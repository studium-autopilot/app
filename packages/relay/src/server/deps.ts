/**
 * What the relay's server is given: its storage, the platform's crypto, the clock, the pepper its challenges are MACed under and
 * the creation gates that are on, and where a brake step it sets is announced. A request also gets `waitUntil`, so a release or a
 * delete outlives a client that left. The relay adds `usage` to a request's own copy: the counts of the device it authenticates.
 */
import type { Platform } from "@studium-autopilot/connector";
import { berlinToday, berlinToUtc, addDays, fromDayNumber, type Clock, type IsoDate } from "@studium-autopilot/core";
import type { SpaceGate } from "./gate/gate";
import type { RelayLive } from "./live";
import type { RelayBucket, RelayDb } from "./storage";

export interface RelayDeps {
  db: RelayDb;
  bucket: RelayBucket;
  platform: Platform;
  clock: Clock;
  /** 32 bytes; the Worker's secret. */
  pepper: Uint8Array;
  /** The gates whose switch is on, by kind. */
  gates: readonly SpaceGate[];
  /** The spaces' hubs for the live channel; absent: there is none, and devices look now and then. */
  live?: RelayLive;
  /** Kinds and numbers only: never an id, label, name or token. */
  log(entry: Record<string, unknown>): void;
  /**
   * A brake step this isolate set (`relay_new_paused`, `relay_writes_paused`, `relay_off`), or an `open` creation the pool refused
   * (`relay_open_pool_used`), or the `open` spaces' share of the day used up (`relay_open_share_used`), with numbers only: the alert mail.
   */
  alert?(kind: string, numbers: Record<string, number>): void;
  /** Set by the relay for each request (`ledger.ts`); absent in the crons. */
  usage?: RequestUsage;
}

/** A device's counts of a UTC day that its row doesn't hold yet. */
export interface DeviceCounts {
  day: IsoDate;
  requests: number;
  rowsRead: number;
}

/** What a request tells the relay's counters about the device it authenticated as (`auth.ts`, `claim.ts`). */
export interface RequestUsage {
  /** The request carried this device's valid credential: it counts as the device's, and its counts so far come back. */
  authenticated(space: string, slot: string): DeviceCounts;
  /** The request is for a space of class `open`: what it uses counts into their share of the day (`OPEN_SHARE`). */
  open(): void;
  /** That share is used up: the spaces of class `open` wait until 00:00 UTC. */
  readonly openPaused: boolean;
  /** The device's counts not yet in its row. */
  pending(space: string, slot: string): DeviceCounts;
  /** `counts` went into the device's row. */
  written(space: string, slot: string, counts: DeviceCounts): void;
  /** The device reached its day's cap (`error` names which): this isolate refuses it before D1 until `until`. */
  capped(space: string, slot: string, until: number, error: string): void;
}

export interface RequestContext {
  waitUntil(promise: Promise<unknown>): void;
}

const DAY_MS = 86_400_000;

/** The Berlin day: the caps a student meets reset at its midnight. */
export const today = (deps: Pick<RelayDeps, "clock">): IsoDate => berlinToday(deps.clock);

/** The UTC day: the relay's totals count it, as Cloudflare's free limits do. */
export const utcDay = (deps: Pick<RelayDeps, "clock">): IsoDate => fromDayNumber(Math.floor(deps.clock.now() / DAY_MS));

/** 00:00 UTC after now: the relay's day budgets reset then. */
export const nextUtcMidnight = (deps: Pick<RelayDeps, "clock">): number =>
  (Math.floor(deps.clock.now() / DAY_MS) + 1) * DAY_MS;

/** Seconds until `at`, at least 1, for `retry-after`. */
export const secondsUntil = (deps: Pick<RelayDeps, "clock">, at: number): string =>
  String(Math.max(1, Math.ceil((at - deps.clock.now()) / 1000)));

/** Seconds until the next Berlin midnight, for `retry-after` on a day's cap. */
export const untilTomorrow = (deps: Pick<RelayDeps, "clock">): string =>
  String(Math.max(1, Math.ceil((berlinToUtc(addDays(today(deps), 1), 0) - deps.clock.now()) / 1000)));
