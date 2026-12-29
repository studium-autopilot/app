/**
 * Carrying: on each backend it syncs, this device keeps every other device's months it holds events of
 * complete, so ratings cross between iCloud and the relay and outlive the device that made them. It never writes another
 * device's own month file: only the folder's own device writes `learning-YYYY-MM.jsonl`, and a carrier writes its copy beside it,
 * `carried-YYYY-MM.jsonl` (`copyFile.ts`), so no listing, however far behind, can make a carrier replace a device's own file.
 * For a folder F and a month m, H is what this device holds with `source = F` in m; F's own file there is o, its copy c. Nothing
 * is written where the backend holds all of H (o or c read whole holding it, the two such reads together, or o or c at the
 * version of an entry in `SyncValues.carried` that held it; two reads that hold it only together leave c's entry, so a growth
 * of H reaches rule 2); otherwise c is written
 * 1. when this sync read c whole and it lacks some of H: c's events and H, c's line kept on an id both hold;
 * 2. when c is at the version a whole read found holding all of H then and H grew since: H, which holds everything c held (an
 *    entry that can't say so, `licensed` false, drops c's mark instead, so c is read once first);
 * 3. never after a read of o or c that didn't come (pending, refused, cut at the sync's time), nor one in part, of a newer app's
 *    format or unreadable; and a folder and month whose files read so on any backend (`notWhole`) is written to no backend;
 * 4. when a complete listing lacks both o and c: H, on every backend. A listing behind risks only a copy: one it hid is replaced
 *    by what this device holds, whose events F's own files hold where F still writes (› Limits);
 * and, with no c listed, beside an o this sync read whole lacking some of H, or at the version of an entry H outgrew (one not
 * `licensed`, seeded ones too, reads o once first): H. An o listed with nothing known of it writes nothing.
 * Guards: only after this device's own files went (`runSync`); nothing while the relay's space has one device; a folder whose own
 * device writes here (its `state.json` listed) gets no write, a lack or a growth, before that device had 1 h; where writes count
 * (`skipEchoWrites`, the relay) at most 8 a Berlin day, a folder's current month at most once an hour and the current months at
 * most 4 of them; a refusal ends carrying for the sync. A lack a whole read found is kept as an entry H outgrew, so a write a
 * guard holds back goes once it allows (`Carried.due`): the file isn't read again. Apps before the copy skip its name, and never write it.
 */
import {
  addDays,
  berlinToUtc,
  encodeEventFile,
  eventFileName,
  eventMonth,
  eventMonthSpan,
  isDeviceId,
  monthOfEventFile,
  STATE_FILE,
  toBerlin,
  type LearningEvent,
} from "@studium-autopilot/core";
import type { CarriedFile, SyncKey, SyncValues } from "../../data/deviceRepo";
import { carriedEventKeys, eventsOfSourceBetween } from "../../data/learningRepo";
import type { Runtime } from "../runtime";
import type { SyncBackend, SyncListing } from "./backend";
import { copyFileName } from "./copyFile";
import { markOf, syncing, type MonthRead, type OwnWrite } from "./syncFiles";

const HOUR = 3_600_000;
/** Where writes count: other devices' files a device writes a Berlin day, and how many of them current months (the rest backfill). */
export const CARRY_WRITES_A_DAY = 8;
export const CURRENT_CARRIES_A_DAY = 4;
/** How long a write waits for the folder's own device when it writes on that backend (it writes within its 15 minutes). */
export const OWNER_WAIT_MS = HOUR;
/** Where writes count: how often a folder's current month is carried at most. */
export const CURRENT_CARRY_EVERY_MS = HOUR;

export interface CarryInput {
  key: SyncKey;
  listing: SyncListing;
  /** What this sync read (`Incoming.months`). */
  months: ReadonlyMap<string, MonthRead>;
  /** How many devices share the files where the backend says (the relay's space); null: it doesn't. */
  devices: number | null;
  /**
   * Whether copies may be written in this sync (this device's own files went, and there is room). Without it, what this sync's
   * reads showed is still recorded (`carried`), as are the lacks it found: its read marks are kept, so those files aren't read
   * again, and a lack found now and not recorded would never be carried.
   */
  writes: boolean;
}

export interface Carried {
  /** The files written, in order. */
  writes: OwnWrite[];
  /** The backend refused a write: carrying stopped, and the refusal is the sync's problem. */
  refused: "paused" | "writes-paused" | "full" | "removed" | null;
  /** A write didn't get through (no connection, no answer): it is still to be made, unlike one a guard holds back. */
  failed: boolean;
  /**
   * When the first write a guard's time held back may go; null: none was. Nothing else may ask for a sync by then: the live line
   * stands and no device changes anything.
   */
  due: number | null;
  /** Marks to drop: files read once more, soon, before a copy is written on what their entry says (one that isn't licensed). */
  dropped: string[];
  values: Pick<SyncValues, "carried" | "carriedAt" | "lackingSince" | "carryDay">;
}

/** The month of an event file's mark (`<device>/learning-YYYY-MM.jsonl`); null for any other mark. */
const monthOfMark = (mark: string): string | null => monthOfEventFile(mark.split("/")[1] ?? "");

/** The mark of the month file of `source` that holds an event at `t`; null for a time whose month has no file (none is read so). */
function eventMark(source: string, t: number): string | null {
  try {
    const mark = markOf({ device: source, name: eventFileName(eventMonth(t)) });
    return monthOfMark(mark) === null ? null : mark;
  } catch {
    return null;
  }
}

/** What this device holds of each other folder and month (H), by the mark of the folder's own month file. */
async function heldByFile(rt: Runtime): Promise<Map<string, Set<string>>> {
  const held = new Map<string, Set<string>>();
  for (const { id, source, t } of await carriedEventKeys(rt.db, rt.device.deviceId)) {
    if (!isDeviceId(source)) continue;
    const mark = eventMark(source, t);
    if (mark === null) continue;
    const ids = held.get(mark);
    if (ids) ids.add(id);
    else held.set(mark, new Set([id]));
  }
  return held;
}

const holdsAll = (file: ReadonlySet<string>, ids: ReadonlySet<string>) => [...ids].every((id) => file.has(id));
/** How many of `ids` the file holds: an entry's count where a whole read found it lacking. */
const heldOf = (file: ReadonlySet<string>, ids: ReadonlySet<string>) => [...ids].filter((id) => file.has(id)).length;

/**
 * The other devices' month files on `backend` that lack what this device holds of them, written by the rules above, newest month
 * first. Runs after this device's own files went; `rt.device[key]` holds the backend's values as stored before this sync.
 */
export async function carryFolders(rt: Runtime, backend: SyncBackend, input: CarryInput): Promise<Carried> {
  const stored = rt.device[input.key];
  const now = rt.deps.clock.now();
  const today = toBerlin(now).date;
  const current = eventMonth(now);
  const carried: Record<string, CarriedFile> = { ...(stored.carried ?? {}) };
  // A folder's current month only: once the month is over its carries are no longer spaced.
  const carriedAt = Object.fromEntries(
    Object.entries(stored.carriedAt).filter(([mark]) => monthOfMark(mark) === current),
  );
  const lackingSince: Record<string, number> = {};
  const day = stored.carryDay?.day === today ? { ...stored.carryDay } : { day: today, writes: 0, current: 0 };
  const result: Carried = {
    writes: [],
    refused: null,
    failed: false,
    due: null,
    dropped: [],
    values: { carried, carriedAt, lackingSince, carryDay: stored.carryDay },
  };
  const listed = new Map(input.listing.files.map((file) => [markOf(file), file]));
  // A `state.json` listed here is its own device's (no carrier writes one): that device writes this backend.
  const owners = new Set(input.listing.files.filter((file) => file.name === STATE_FILE).map((file) => file.device));
  const metered = backend.skipEchoWrites;
  const alone = input.devices !== null && input.devices <= 1;
  const other = rt.device[input.key === "sync" ? "relay" : "sync"];
  // Read in part, newer or unreadable on any backend: carried to none.
  const notWhole = new Set([...other.notWhole, ...notWholeAfter(stored.notWhole, input.months, rt.device.deviceId)]);
  const held = await heldByFile(rt);
  const record = (mark: string, version: string | null, count: number, licensed: boolean) => {
    if (version === null) delete carried[mark];
    else carried[mark] = { version, count, licensed };
  };
  // The file at `mark` holds all of `ids`: read whole so in this sync, or listed at the version of an entry that held as many.
  const holds = (mark: string, ids: ReadonlySet<string>): boolean => {
    const file = listed.get(mark);
    if (!file) return false;
    const read = input.months.get(mark);
    if (read) return read.kind === "whole" && holdsAll(read.ids, ids);
    const entry = carried[mark];
    return entry !== undefined && entry.version === file.version && entry.count >= ids.size;
  };
  const marks = [...held.keys()].flatMap((mark) => {
    const month = monthOfMark(mark);
    return month === null ? [] : [{ mark, month }];
  });
  marks.sort((a, b) =>
    a.month !== b.month ? (a.month < b.month ? 1 : -1) : a.mark < b.mark ? -1 : a.mark > b.mark ? 1 : 0,
  );
  /** Whether a guard that began at `since` holds a write back for `ms`; a clock set back since doesn't stretch it. */
  const heldBack = (since: number | undefined, ms: number): boolean => {
    if (since === undefined || now < since || now - since >= ms) return false;
    result.due = Math.min(result.due ?? Infinity, since + ms);
    return true;
  };
  const midnight = berlinToUtc(addDays(today, 1), 0);
  // A refusal or the switch turned off ends the writes, never what the reads showed: every mark is still visited.
  let writing = input.writes;
  for (const { mark, month } of marks) {
    const [device] = mark.split("/") as [string];
    const copyName = copyFileName(month);
    const copyMark = markOf({ device, name: copyName });
    if (notWhole.has(mark) || notWhole.has(copyMark)) continue;
    const ids = held.get(mark)!;
    const own = listed.get(mark);
    const ownRead = input.months.get(mark);
    const file = listed.get(copyMark);
    const read = input.months.get(copyMark);
    for (const [at, listedAt, readAt] of [
      [mark, own, ownRead],
      [copyMark, file, read],
    ] as const) {
      if (listedAt && readAt?.kind === "whole" && holdsAll(readAt.ids, ids))
        record(at, listedAt.version, ids.size, holdsAll(ids, readAt.ids));
    }
    if (holds(mark, ids) || holds(copyMark, ids)) continue;
    if (ownRead?.kind === "whole" && read?.kind === "whole" && holdsAll(new Set([...ownRead.ids, ...read.ids]), ids)) {
      // Held only together: c's entry stands for the pair while o stays (o's own events never leave it), so a growth writes H.
      if (file) record(copyMark, file.version, ids.size, holdsAll(ids, read.ids));
      continue;
    }
    // What of c the write keeps (rule 1), or null when nothing is written; and the entry that licenses it (rule 2).
    let keep: readonly LearningEvent[] | null = null;
    let licensed = true;
    let entryAt: string | null = null;
    if (file && read) {
      // Rule 1: read whole in this sync. Rule 3: never after a read that wasn't.
      if (read.kind !== "whole") continue;
      keep = read.events;
      licensed = holdsAll(ids, read.ids);
      // The lack is kept as an entry H outgrew: should a guard hold the write back, rule 2 writes it once the guard allows.
      record(copyMark, file.version, heldOf(read.ids, ids), licensed);
    } else if (file) {
      // Rule 2: unchanged since a read that held all of H then; a missing version never matches.
      const entry = carried[copyMark];
      if (!entry || entry.version !== file.version || ids.size <= entry.count) continue;
      keep = [];
      entryAt = copyMark;
    } else if (own) {
      // No copy yet: one beside o only where o is known to lack some of H (read whole in this sync, or at an entry H outgrew).
      const entry = carried[mark];
      if (
        ownRead?.kind !== "whole" &&
        (ownRead || entry === undefined || entry.version !== own.version || ids.size <= entry.count)
      )
        continue;
      keep = [];
      // Read whole in this sync: the lack is kept as an entry H outgrew, so a write a guard holds back goes once it allows.
      if (ownRead) record(mark, own.version, heldOf(ownRead.ids, ids), holdsAll(ids, ownRead.ids));
      else entryAt = mark;
    } else if (input.listing.complete) keep = [];
    if (keep === null) continue;
    // None is written while alone, nor before its folder's own device had its hour, nor past the day's carries.
    if (alone) continue;
    if (owners.has(device)) {
      const since = Math.min(stored.lackingSince[mark] ?? now, now);
      lackingSince[mark] = since;
      if (heldBack(since, OWNER_WAIT_MS)) continue;
    }
    if (metered) {
      if (day.writes >= CARRY_WRITES_A_DAY || (month === current && day.current >= CURRENT_CARRIES_A_DAY)) {
        result.due = Math.min(result.due ?? Infinity, midnight);
        continue;
      }
      if (month === current && heldBack(carriedAt[mark], CURRENT_CARRY_EVERY_MS)) continue;
    }
    if (!writing) continue;
    // An entry that can't say its file held nothing beyond H (or, seeded, that the read was whole): the file is read once first.
    if (entryAt !== null && !carried[entryAt]!.licensed) {
      result.dropped.push(entryAt);
      continue;
    }
    if (!syncing(rt, input.key)) {
      writing = false;
      continue;
    }
    const { from, to } = eventMonthSpan(month);
    // c's events first: on an id both hold, c's line is the one kept (`sortEvents` keeps the first).
    const events = [...keep, ...(await eventsOfSourceBetween(rt.db, device, from, to))];
    const answer = await backend.write(device, copyName, encodeEventFile(events));
    if (answer.kind !== "ok") {
      if (answer.kind === "failed") result.failed = true;
      else result.refused = answer.kind;
      writing = false;
      continue;
    }
    result.writes.push({ device, name: copyName, version: answer.version, seq: answer.seq });
    record(copyMark, answer.version, ids.size, licensed);
    delete lackingSince[mark];
    if (metered) {
      day.writes++;
      if (month === current) {
        day.current++;
        carriedAt[mark] = now;
      }
    }
  }
  result.values.carryDay = metered && day.writes > 0 ? day : stored.carryDay;
  return result;
}

/**
 * A backend's `notWhole` after this sync's reads: another device's month file read in part, newer or unreadable joins it, one
 * read whole leaves it.
 */
export function notWholeAfter(
  notWhole: readonly string[],
  months: ReadonlyMap<string, MonthRead>,
  me: string,
): string[] {
  const after = new Set(notWhole);
  for (const [mark, read] of months) {
    if (read.device === me) continue;
    if (read.kind === "whole") after.delete(mark);
    else after.add(mark);
  }
  return [...after].sort();
}

/**
 * The update's seed of `carried` from the read marks (null before it): each other device's month file read at its listed
 * version, with what this device holds of it, which came from those files on a device that syncs through one backend. A mark
 * can't tell a whole read from an unreadable one, so a seeded entry never licenses a write. A file this device also marked on
 * its other backend may differ there: its mark is dropped instead, and it is read once.
 */
export async function seedCarried(
  rt: Runtime,
  key: SyncKey,
  read: Readonly<Record<string, string>>,
): Promise<{ carried: Record<string, CarriedFile>; dropped: string[] }> {
  const me = rt.device.deviceId;
  const other = rt.device[key === "sync" ? "relay" : "sync"].read;
  const marks = Object.entries(read).filter(([mark, version]) => {
    const [device = "", name = ""] = mark.split("/");
    return version !== "" && device !== me && monthOfEventFile(name) !== null;
  });
  if (marks.length === 0) return { carried: {}, dropped: [] };
  const held = await heldByFile(rt);
  const carried: Record<string, CarriedFile> = {};
  const dropped: string[] = [];
  for (const [mark, version] of marks) {
    if (other[mark] !== undefined) dropped.push(mark);
    else carried[mark] = { version, count: held.get(mark)?.size ?? 0, licensed: false };
  }
  return { carried, dropped };
}
