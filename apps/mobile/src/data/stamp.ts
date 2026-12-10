/**
 * This device's one hybrid logical clock (core `time/hybridClock.ts`), for every synced write: a user row's stamp (`next`), a
 * learning event's time (`last`, then `took`, around core's `stampEvent`) and a document's acknowledgment. One clock for all of
 * them, so a row written after a rating always sorts after it, and both sort after everything this device has merged from
 * another (`observe`, with core's skew cap). Sync merges rows by the higher stamp, the device id breaking ties.
 */
import { nextStamp, observeStamp, type Clock } from "@studium-autopilot/core";
import type { Db } from "./db";
import type { SyncedTx } from "./syncedTx";

/**
 * Stamps below this are provisional (`Stamper.provisional`). Every real stamp is a time since 1970 in milliseconds, far above it.
 */
export const PROVISIONAL_BELOW = 1_000_000_000;

const PROVISIONAL_EPOCH = Date.UTC(2026, 0, 1);
/** Room for one device's provisional writes after its first; 1 and 0 stay below every first start (old acknowledgments). */
const PROVISIONAL_ROOM = 1_000_000;

/**
 * Where a first start's provisional stamps begin: one lower for every second it began later, so of two first starts that
 * didn't see each other the earlier one's answers win, the profile that was in iCloud first (by the devices' clocks). Above 1
 * until about 2057.
 */
export const provisionalBase = (now: number): number =>
  Math.max(2, PROVISIONAL_BELOW - PROVISIONAL_ROOM - Math.max(0, Math.floor((now - PROVISIONAL_EPOCH) / 1000)));

export interface Stamp {
  at: number;
  /** The writing device's id. */
  by: string;
}

/** The stamps of synced writes take the transaction they write in (`SyncedTx`): a plain one has no stamp to give. */
export interface Stamper {
  next(tx: SyncedTx): Stamp;
  /** The clock's last time: a learning event's stamp comes after it. */
  last(): number;
  /** A time this device gave a learning event itself, in the transaction that stores it. */
  took(tx: SyncedTx, t: number): void;
  /** Takes another device's time into account (sync); at most `MAX_CLOCK_SKEW_MS` ahead of this device's clock. */
  observe(t: number): void;
  /**
   * A stamp below every real one: every version another device wrote for real wins over it, and so does an earlier first start's
   * (`provisionalBase`). After `held`, this device's own latest provisional stamp in the row (0 without one), so a later answer
   * replaces an earlier one. The first start's answers, before this device has merged the student's other devices (docs/sync.md ›
   * First start). They stay provisional until the student edits the field.
   */
  provisional(tx: SyncedTx, held: number): Stamp;
  /**
   * An acknowledgment's stamp (`documentRepo.putState`), the one taken outside a synced transaction: an acknowledgment is its own
   * row, which a merge's `applySeen` weighs against the one it holds when it writes.
   */
  acknowledgment(): Stamp;
  /** This device's new id, taken when another device turned out to have the old one too: later stamps carry it. */
  rename(device: string): void;
  /** A synced write changed the database (`services/rowWrite.ts`): the device's sync files should carry it. */
  wrote(): void;
}

/** `wrote` hears every synced write that changed something; a stamp alone, of a write that changed nothing, isn't one. */
export function createStamper(clock: Clock, device: string, last = 0, wrote: () => void = () => undefined): Stamper {
  let lastT = last;
  let id = device;
  const next = (): Stamp => {
    lastT = nextStamp(lastT, clock.now());
    return { at: lastT, by: id };
  };
  return {
    next: (_tx) => next(),
    acknowledgment: next,
    last: () => lastT,
    took(_tx, t) {
      lastT = Math.max(lastT, t);
    },
    observe(t) {
      lastT = observeStamp(lastT, t, clock.now());
    },
    provisional(_tx, held) {
      return { at: held > 0 ? held + 1 : provisionalBase(clock.now()), by: id };
    },
    rename(next) {
      id = next;
    },
    wrote,
  };
}

const LATEST = (writer: string) =>
  `SELECT MAX(updated_at) AS t FROM user_row WHERE updated_by ${writer} UNION ALL SELECT MAX(t) AS t FROM learning_event WHERE device ${writer}`;

/**
 * Where the clock starts at launch, so a restarted app never stamps below what it held: after this device's own latest stamp
 * (rows and learning events), and after the other devices' latest as a merge takes it in, at most `MAX_CLOCK_SKEW_MS` ahead of
 * `now`. A row or a rating stamped a day ahead by a device with a wrong clock moves this device's stamps, rows and learning times
 * alike, no further after a restart than it did when it was merged: the one cap for all of them. Every acknowledgment counts as
 * another device's: this device's own may stand just after one of a device whose clock runs ahead (`documentRepo.putState`), and
 * a later one of that document is stamped after it again there.
 */
export async function lastStamp(db: Db, device: string, now: number): Promise<number> {
  const own = await db.get<{ t: number | null }>(`SELECT MAX(t) AS t FROM (${LATEST("= ?")})`, [device, device]);
  const others = await db.get<{ t: number | null }>(
    `SELECT MAX(t) AS t FROM (${LATEST("<> ?")} UNION ALL SELECT MAX(seen_t) AS t FROM document_state WHERE seen_by <> '')`,
    [device, device],
  );
  return observeStamp(own?.t ?? 0, others?.t ?? 0, now);
}
