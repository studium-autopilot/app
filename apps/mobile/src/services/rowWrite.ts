/**
 * A write of the student's synced data (docs/sync.md › Merge): one transaction that takes its stamp inside it and reads what the
 * new value builds on from the rows as stored, never from the copies in memory (`rt.user`, `rt.learning`). The database runs
 * transactions one after another, so a sync's merge lands before such a write or after it, never between its read and its write:
 * one that committed while the action waited is in what the write reads, and its stamps are below the write's, since the merge
 * took them in before it committed; the copies in memory catch up only after. Only this file makes the transaction such a write
 * takes (`SyncedTx`, `data/syncedTx.ts`): a plain one can neither stamp nor write a synced row. The lint rules
 * `studium/stamp-in-transaction` and `studium/write-from-stored` keep every stamp inside the function given here and the runtime out
 * of it.
 */
import { stampEvent, type EventBody, type EventHeader } from "@studium-autopilot/core";
import type { DeviceClock } from "@studium-autopilot/core";
import type { Db } from "../data/db";
import { loadDeviceValue } from "../data/deviceRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import type { Runtime } from "./runtime";

const totalChanges = async (tx: Db): Promise<number> =>
  (await tx.get<{ n: number }>("SELECT total_changes() AS n"))?.n ?? 0;

/**
 * `work` in one transaction; when it changed anything, sync hears of it (the stamper's `wrote`) and writes this device's files.
 * A write that leaves every row as it was (housekeeping with nothing to move) asks for no sync.
 */
export function syncedWrite<T>(rt: Runtime, work: (tx: SyncedTx) => Promise<T>): Promise<T> {
  const { stamper } = rt;
  return rt.db.transaction(async (tx) => {
    const before = await totalChanges(tx);
    const result = await work(tx as SyncedTx);
    if ((await totalChanges(tx)) !== before) stamper.wrote();
    return result;
  });
}

/** Rows written at one stamp of the device's clock, taken inside the transaction. */
export function writeRows<T>(rt: Runtime, work: (tx: SyncedTx, at: Stamp) => Promise<T>): Promise<T> {
  const { stamper } = rt;
  return syncedWrite(rt, (tx) => work(tx, stamper.next(tx)));
}

/**
 * A sync's merge (`services/sync/runSync.ts`): other devices' rows and learning events into the database, in one transaction. It
 * takes no stamp (the lint rule `studium/stamp-in-transaction` doesn't count it as a synced write) and asks for no sync: the sync
 * writes this device's files right after it.
 */
export function mergeWrite<T>(rt: Runtime, work: (tx: SyncedTx) => Promise<T>): Promise<T> {
  return rt.db.transaction((tx) => work(tx as SyncedTx));
}

/** A new learning event of this device with what it changes: its id and time taken inside the transaction (docs/learning.md). */
export interface StampedEvent<B extends EventBody> {
  clock: DeviceClock;
  event: EventHeader & B;
}

/**
 * A learning event of this device (rating, undo, suspend, …), stamped inside the transaction that stores it: after every event and
 * row a merge committed before it, from the device's one clock (`data/stamp.ts`). Its device and number come from the database as
 * the transaction sees it, never from the copy in memory: a merge that gave this device a new id saved it in its own transaction,
 * so the event carries the new one, and two events written one right after the other never take one number. One a merge gave the
 * same number keeps apart by its tag (core `eventId`).
 *
 * A card action (suspend, unsuspend, reset, bury) also comes after every event of its card, so it overrides one stamped ahead by a
 * device whose clock ran more than the skew cap fast; the clock itself moves no further than it would (`took` gets its own time).
 */
export function writeEvent<B extends EventBody, T>(
  rt: Runtime,
  body: B,
  work: (tx: SyncedTx, stamped: StampedEvent<B>) => Promise<T>,
): Promise<T> {
  const { stamper, deps } = rt;
  const loaded = rt.learning.clock.device;
  return syncedWrite(rt, async (tx) => {
    const device = await loadDeviceValue(tx, "deviceId", loaded);
    const own = await tx.get<{ seq: number | null }>("SELECT MAX(seq) AS seq FROM learning_event WHERE device = ?", [
      device,
    ]);
    const clock: DeviceClock = { device, nextSeq: own?.seq == null ? 0 : own.seq + 1, lastT: stamper.last() };
    const stamped = stampEvent(clock, deps.clock.now(), body, deps.random);
    stamper.took(tx, stamped.event.t);
    const after = await cardActionFloor(tx, body);
    if (after <= stamped.event.t) return work(tx, stamped);
    return work(tx, { clock: { ...stamped.clock, lastT: after }, event: { ...stamped.event, t: after } });
  });
}

/** The time a card action must pass: one after its card's latest event; 0 for anything else. */
async function cardActionFloor(tx: Db, body: EventBody): Promise<number> {
  if (body.kind === "rate" || body.kind === "undo") return 0;
  const latest = await tx.get<{ t: number | null }>("SELECT MAX(t) AS t FROM learning_event WHERE card_id = ?", [
    body.cardId,
  ]);
  return latest?.t == null ? 0 : latest.t + 1;
}
