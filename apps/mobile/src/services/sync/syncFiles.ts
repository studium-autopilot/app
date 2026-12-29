/**
 * The two halves of a sync's file work: reading every device's files that changed since they were last
 * read, this device's own included (they may hold more than the database), and writing this device's own files when what they
 * would hold changed or they are gone. An own file is replaced only once this device has read the version it replaces. A folder's
 * month comes as its own file and as a carrier's copy beside it (`copyFile.ts`), both read as that folder's events; this device
 * writes only its own names. The copies it writes of other folders are `carry.ts`'s, on what the reads here found in them
 * (`Incoming.months`).
 */
import {
  canonicalRow,
  decodeEventFile,
  decodeStateFile,
  encodeEventFile,
  encodeStateFile,
  eventFileName,
  eventMonth,
  eventMonthSpan,
  isDeviceId,
  rowId,
  STATE_FILE,
  type LearningEvent,
  type SyncRow,
} from "@studium-autopilot/core";
import { ownEventsBetween, ownEventTimes } from "../../data/learningRepo";
import type { SyncKey } from "../../data/deviceRepo";
import { allRows, isRelayOnly } from "../../data/userRows";
import { RELAY_PAGES_CONSENT_VERSION } from "../relay/keeper";
import type { Runtime } from "../runtime";
import type { SyncBackend, SyncFile, SyncListing, SyncReason, SyncWrite } from "./backend";
import { copyFileName, monthOfCopyFile, monthOfFile } from "./copyFile";
import type { EventBatch } from "./syncLearning";

/** How long a read waits for a file's bytes to come from the cloud; one that takes longer is read at the next sync. */
const READ_TIMEOUT_MS = 20_000;
/**
 * A read after one in the same sync whose bytes didn't come in time (offline, a slow download): a file that is here is read, one
 * that isn't starts downloading for the next sync. Without it every evicted file waited 20 s in turn offline, and this device's
 * own uploads, which come after the reads, waited minutes with them.
 */
const AFTER_TIMEOUT_MS = 1;

export interface Incoming {
  rows: SyncRow[];
  /** Some of `rows` came from another device's state file (not only this device's own, read back). */
  othersRows: boolean;
  /**
   * Each other device's state file this sync read, with the rows this app read from it: none from one it can't read (damaged, or
   * a newer app's format), which carries nothing for this device and the devices like it.
   */
  states: { device: string; rows: SyncRow[] }[];
  events: EventBatch[];
  /** The marks after this read: each file read, at its version (`UNKNOWN_VERSION` where it is read again at the next sync). */
  read: Record<string, string>;
  /** A listed file didn't arrive in time, failed or was gone when read; it is read at the next sync. */
  pending: boolean;
  /** One of them is this device's own (not a copy, which it never writes): its files aren't written over before they were read. */
  ownPending: boolean;
  /** A file written by a newer app in a format this one can't read; it is read again once this app is updated. */
  newer: boolean;
  /** Why the backend refused a read (`SyncRead` `refused`): the sync's problem. */
  refused: SyncReason | null;
  /** The hash of this device's own state file where this sync read it, to tell whether this device wrote it. */
  ownState: string | null;
  /**
   * This device's own state file came in bytes that aren't it (`SyncRead` `unreadable`): it holds none of this device's rows, so
   * what this device wrote there no longer counts, and the state is written whole.
   */
  ownStateUnreadable: boolean;
  /** Every month file this sync read, this device's own and the others', by mark (`device/name`): what it holds and how it read. */
  months: Map<string, MonthRead>;
}

/**
 * How a month file read: `whole` (its text opened, a format this app knows, every line an event that decoded to what the line
 * says, by key and value), `part` (a line skipped, or one whose event differs from it: a field this app doesn't know dropped,
 * a value clamped, a default added), `newer` (a newer app's format) or `unreadable` (bytes that aren't the file, or a text that
 * isn't one). A file whose read didn't come isn't among them.
 */
export type ReadKind = "whole" | "part" | "newer" | "unreadable";

export interface MonthRead {
  device: string;
  name: string;
  month: string;
  /** The listed version it was read at. */
  version: string | null;
  kind: ReadKind;
  /** The events this app read from it; none from a file it couldn't read. */
  events: readonly LearningEvent[];
  ids: ReadonlySet<string>;
}

export const markOf = (file: Pick<SyncFile, "device" | "name">) => `${file.device}/${file.name}`;

/** The mark of a file read at a version the listing didn't give: no listed version equals it, so it is read again. */
const UNKNOWN_VERSION = "";

/** What a file whose bytes aren't it decodes to: as a damaged one, nothing. */
const UNREADABLE = { kind: "unreadable" } as const;
/** What bytes in a newer app's format decode to (`SyncRead` `newer`): as a file of a newer format version. */
const NEWER = { kind: "newer" } as const;

/** The backend's switch is on and this isn't the demo: a sync through it may read and write. */
export const syncing = (rt: Runtime, key: SyncKey): boolean => rt.device[key].on && !rt.device.demo;

/**
 * Every row this device holds for its state file on the backend `key` names, in key order, so the same rows give the same bytes.
 * The relay's own (`isRelayOnly`) go only there, and only from a device whose student agreed to a consent that names them.
 */
export async function ownRows(rt: Runtime, key: SyncKey): Promise<SyncRow[]> {
  const rows = [...(await allRows(rt.db)), ...rt.docs.store.seenRows()];
  const relayOnly = key === "relay" && (rt.device.relay.consent?.version ?? 0) >= RELAY_PAGES_CONSENT_VERSION;
  return rows.filter((row) => relayOnly || !isRelayOnly(row)).sort((a, b) => (rowId(a) < rowId(b) ? -1 : 1));
}

/** One version of a row, whole: two rows with the same key are the same version. */
export function versionKey(row: SyncRow): string {
  const { kind, key, value, t, device, deleted, origin, effectiveAt } = canonicalRow(row);
  return JSON.stringify([kind, key, value, t, device, deleted, origin ?? null, effectiveAt ?? null]);
}

/** The state file this device would write now, and its hash. */
export async function ownState(rt: Runtime, rows: readonly SyncRow[]): Promise<{ text: string; hash: string }> {
  const { text } = encodeStateFile(
    rt.device.deviceId,
    rows.filter((row) => !isRelayOnly(row)),
    rows.filter(isRelayOnly),
  );
  return { text, hash: await rt.deps.sha256(utf8(text)) };
}

/** How a sync reads: the hash for this device's own state file, and how long the next read may wait (0: none starts). */
export interface ReadOptions {
  sha256(bytes: Uint8Array): Promise<string> | string;
  waitMs(): number;
  /** Which backend the files come from: only the relay's bring its own rows (`isRelayOnly`). */
  key: SyncKey;
}

/** Reads wait at most `READ_TIMEOUT_MS` each, and none ends after `until` (null: no such time). */
export const readWait = (now: () => number, until: number | null) => (): number =>
  until === null ? READ_TIMEOUT_MS : Math.max(0, Math.min(READ_TIMEOUT_MS, until - now()));

export async function readChanged(
  backend: SyncBackend,
  files: readonly SyncFile[],
  marks: Readonly<Record<string, string>>,
  me: string,
  options: ReadOptions,
): Promise<Incoming> {
  const incoming: Incoming = {
    rows: [],
    othersRows: false,
    states: [],
    events: [],
    read: { ...marks },
    pending: false,
    ownPending: false,
    newer: false,
    refused: null,
    ownState: null,
    ownStateUnreadable: false,
    months: new Map(),
  };
  let timedOut = false;
  // A file read in part is read again at every sync; where reads are slow requests that end at a time, the files that may hold
  // news go first (`SyncBackend.newsFirst`), each group in the listing's order.
  const again = (file: SyncFile) => marks[markOf(file)] === UNKNOWN_VERSION;
  const order = backend.newsFirst ? [...files.filter((file) => !again(file)), ...files.filter(again)] : files;
  for (const file of order) {
    const state = file.name === STATE_FILE;
    // A name this app doesn't know is a newer app's file: left alone.
    if (!isDeviceId(file.device) || (!state && monthOfFile(file.name) === null)) continue;
    // One listed without a version may have changed since it was read (while its bytes weren't here): its mark is never a
    // version (`UNKNOWN_VERSION`), so it is read every time.
    if (marks[markOf(file)] === file.version) continue;
    // Past the sync's time a file isn't read: it is read at the next sync, as one whose text didn't come. After a read that didn't
    // come, iCloud reads only what is here; where reads end at a time (`newsFirst`, the relay) the rest go on within it, so one file
    // that never comes doesn't keep every file after it from being read.
    const wait = timedOut && !backend.newsFirst ? Math.min(AFTER_TIMEOUT_MS, options.waitMs()) : options.waitMs();
    const read = wait > 0 ? await backend.read(file, wait) : null;
    // A file the listing named but whose text didn't come is unknown, not gone: an own one isn't written over before it is read.
    if (read?.kind !== "ok" && read?.kind !== "unreadable" && read?.kind !== "newer") {
      if (read?.kind === "pending") timedOut = true;
      if (read?.kind === "refused") incoming.refused ??= read.reason;
      incoming.pending = true;
      if (file.device === me && monthOfCopyFile(file.name) === null) incoming.ownPending = true;
      continue;
    }
    // Bytes that aren't the file are read as a text this app can't read: no rows, no events. Bytes of a newer app's (`newer`) are
    // left as a file of a newer format is.
    const text = read.kind === "ok" ? read.text : null;
    let skipped = 0;
    if (state) {
      if (file.device === me && read.kind !== "newer") {
        if (text === null) incoming.ownStateUnreadable = true;
        else incoming.ownState = await options.sha256(utf8(text));
      }
      const decoded = read.kind === "newer" ? NEWER : text === null ? UNREADABLE : decodeStateFile(text);
      const all = decoded.kind === "ok" ? [...decoded.rows, ...decoded.relayRows] : [];
      const rows = all.filter((row) => options.key === "relay" || !isRelayOnly(row));
      if (file.device !== me) incoming.states.push({ device: file.device, rows });
      if (decoded.kind === "newer") {
        incoming.newer = true;
        continue;
      }
      if (decoded.kind === "ok") {
        incoming.rows.push(...rows);
        if (file.device !== me && rows.length > 0) incoming.othersRows = true;
        skipped = decoded.skipped;
      }
    } else {
      const decoded = read.kind === "newer" ? NEWER : text === null ? UNREADABLE : decodeEventFile(text);
      const month = monthOfFile(file.name) as string;
      const events = decoded.kind === "ok" ? decoded.events : [];
      // A line kept but altered (`decodeEventFile`'s `altered`) keeps the read mark as before; only carrying sees it (`notWhole`).
      const kind: ReadKind =
        decoded.kind === "ok" ? (decoded.skipped + decoded.altered > 0 ? "part" : "whole") : decoded.kind;
      incoming.months.set(markOf(file), {
        device: file.device,
        name: file.name,
        month,
        version: file.version,
        kind,
        events,
        ids: new Set(events.map((event) => event.id)),
      });
      if (decoded.kind === "newer") {
        incoming.newer = true;
        continue;
      }
      if (decoded.kind === "ok") skipped = decoded.skipped;
      incoming.events.push({ source: file.device === me ? null : file.device, events });
    }
    // A file read in part (a row or line this app skipped) is read again at every sync: a month past never changes, so a mark at
    // its version would keep the rest from the updated app for good. An unreadable one counts as read: its device writes it
    // again, a state file with its next change, a month file once it reads it back without its events (`writeOwnFiles`).
    incoming.read[markOf(file)] = skipped === 0 ? (file.version ?? UNKNOWN_VERSION) : UNKNOWN_VERSION;
  }
  return incoming;
}

/** One file the backend took, with what it answered (`SyncWrite`'s `ok`): this device's own, or one it carried (`device`). */
export interface OwnWrite {
  device: string;
  name: string;
  version: string | null;
  seq: number | null;
}

export interface Written {
  wroteState: string | null;
  /** `SyncValues.coveredState` after this sync. */
  coveredState: string | null;
  wroteMonths: Record<string, number>;
  /** Every file that had to be written was. */
  complete: boolean;
  /** The files written, in order. */
  writes: OwnWrite[];
  /**
   * The backend refused a write: its server takes no request now (`paused`) or no write (`writes-paused`), there is no room, or it
   * no longer knows this device.
   */
  refused: "paused" | "writes-paused" | "full" | "removed" | null;
}

const utf8 = (text: string) => new TextEncoder().encode(text);

export interface OwnFiles {
  /** Whose marks these are: a write stops once that backend's switch is off. */
  key: SyncKey;
  wroteState: string | null;
  coveredState: string | null;
  /**
   * The versions of rows this backend's files carry, when this sync merged rows from them into a state they already carried: the
   * rows held and those read from the file that answers for each (`covered.ts`); null otherwise, and always for a backend that
   * doesn't skip echo writes (iCloud). A state of only such rows isn't written.
   */
  covering: ReadonlySet<string> | null;
  wroteMonths: Readonly<Record<string, number>>;
  /** The read marks after this sync's reads (`Incoming.read`): which files this device has read in this account. */
  read: Readonly<Record<string, string>>;
  /** What this sync read of the month files (`Incoming.months`), the own ones among them. */
  months: ReadonlyMap<string, MonthRead>;
  /** Hears the state file's hash before it is written (`SyncValues.writingState`). */
  starting(hash: string): Promise<void>;
}

/**
 * The state file with every synced row this device knows (its own and the ones it merged, in key order, so the same rows give
 * the same bytes), written when its hash changed, unless every row in it is one this backend's files carry already (`covering`:
 * a merge of another device's rows changed nothing of this device's own); then, newest first, each month file whose number of
 * events changed, or whose version this sync read lacks one of them (another device with this id wrote over it:);
 * not one this sync read whole with every event of its month, nor, where writes count, a missing one
 * whose copy this sync read so (a carrier brought this device's history first). Either is written again when a complete
 * listing doesn't have it (lost, or the student deleted the app's data in iCloud). The backend's answer to each write goes back
 * to the sync (`Written.writes`, `refused`). An own file may
 * hold what the database doesn't (written after the backup this database was restored from, by an earlier install, by another
 * device with this id): it is replaced only when this sync's listing shows it, so this device has read the version it replaces
 * (in this sync or at an earlier one, `readChanged`), or when a complete listing shows it doesn't exist. What this device
 * remembers writing doesn't count: a restored database remembers what it wrote before the backup. Demo mode entered or the
 * switch turned off meanwhile write nothing more.
 */
export async function writeOwnFiles(
  rt: Runtime,
  backend: SyncBackend,
  own: OwnFiles,
  listing: SyncListing,
): Promise<Written> {
  const me = rt.device.deviceId;
  const written: Written = {
    wroteState: own.wroteState,
    coveredState: own.coveredState,
    wroteMonths: { ...own.wroteMonths },
    complete: true,
    writes: [],
    refused: null,
  };
  const rows = await ownRows(rt, own.key);
  const times = await ownEventTimes(rt.db);
  // A device without any of the student's data (a fresh install, one just out of the demo) has nothing to pass on.
  if (rows.length === 0 && times.length === 0) return written;
  const listed = new Set(listing.files.filter((file) => file.device === me).map((file) => file.name));
  const gone = (name: string) => listing.complete && !listed.has(name);
  const known = (name: string) =>
    (listed.has(name) && own.read[markOf({ device: me, name })] !== undefined) || gone(name);
  const write = async (name: string, text: string): Promise<boolean> => {
    if (!syncing(rt, own.key) || !known(name)) return false;
    const result: SyncWrite = await backend.write(me, name, text);
    if (result.kind === "ok") written.writes.push({ device: me, name, version: result.version, seq: result.seq });
    else if (result.kind !== "failed") written.refused = result.kind;
    return result.kind === "ok";
  };
  const { text, hash } = await ownState(rt, rows);
  const covering = own.covering;
  const carried =
    hash === written.wroteState ||
    hash === written.coveredState ||
    (covering !== null && rows.every((row) => covering.has(versionKey(row))));
  if (!carried || gone(STATE_FILE)) {
    await own.starting(hash);
    if (!(await write(STATE_FILE, text))) return { ...written, complete: false };
    written.wroteState = hash;
    written.coveredState = null;
  } else if (hash !== written.wroteState) written.coveredState = hash;
  const counts = new Map<string, number>();
  for (const t of times) {
    const month = eventMonth(t);
    counts.set(month, (counts.get(month) ?? 0) + 1);
  }
  // Where writes count (the relay), a carrier's copy of this folder's month stands in for an own file the listing lacks (a
  // carrier brought this device's history there first): read whole holding every own event of the month, it saves the PUT, and
  // the month is gone only where both names are. Read back without one of them, the own file is written. Elsewhere (iCloud) a
  // device in use always keeps its own file, so what it rated never rests on a carrier's copy there.
  const standIn = backend.skipEchoWrites;
  // The newest month first: where the cloud takes only part (a lone device's first MB on the relay, docs/relay.md › Limits),
  // the state and the latest ratings go up, and the older months wait on the device until there is room.
  for (const [month, count] of [...counts].sort(([a], [b]) => (a < b ? 1 : -1))) {
    const name = eventFileName(month);
    const unchanged = written.wroteMonths[month] === count && !(gone(name) && (!standIn || gone(copyFileName(month))));
    // A newer app's file of this folder (another device with this id, updated) is left as unread.
    const read = own.months.get(markOf({ device: me, name }));
    const back = read?.kind === "newer" ? undefined : read;
    const copy =
      standIn && !listed.has(name) ? own.months.get(markOf({ device: me, name: copyFileName(month) })) : undefined;
    if (unchanged && !back && !copy) continue;
    const { from, to } = eventMonthSpan(month);
    const events = await ownEventsBetween(rt.db, from, to);
    const holds = (file: MonthRead | undefined) => events.every((event) => file?.ids.has(event.id));
    if (((unchanged || back?.kind === "whole") && holds(back)) || (copy?.kind === "whole" && holds(copy))) {
      written.wroteMonths[month] = count;
      continue;
    }
    if (!(await write(name, encodeEventFile(events)))) return { ...written, complete: false };
    written.wroteMonths[month] = count;
  }
  return written;
}
