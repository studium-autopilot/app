/**
 * One sync with the student's other devices: read the files that changed since the last sync, merge their rows and
 * learning events into this device's database, then write this device's own files, then the other devices' month files this
 * backend lacks events of that this device holds (`carry.ts`). Never in demo mode, never with the switch off. Every step can run again: a sync killed on the way reads the same files at the next one and comes to the same rows.
 */
import { latestStamp, mergeRows, rowId, rowsToApply, SYNC_FORMAT, type SyncRow } from "@studium-autopilot/core";
import { NO_CARRIED, NO_OWN_FILES, saveDeviceValues, type SyncKey, type SyncValues } from "../../data/deviceRepo";
import { SEEN_KIND } from "../../data/documentRepo";
import { loadLearning, loadOptionVersions } from "../../data/learningRepo";
import { loadUserState } from "../../data/userRepo";
import { allRows, isRecord, putSyncedRows } from "../../data/userRows";
import { followProgramme, refreshDocumentsView } from "../documents";
import { takeLateEntries } from "../boardChanges";
import { mergeWrite } from "../rowWrite";
import { setDevice, type Runtime } from "../runtime";
import type { SyncBackend, SyncListing } from "./backend";
import { carryFolders, notWholeAfter, seedCarried } from "./carry";
import { covered, type Covered } from "./covered";
import { newDeviceId, renamedValues } from "./deviceId";
import { markOf, readChanged, readWait, syncing, writeOwnFiles, type Incoming, type OwnWrite } from "./syncFiles";
import { mergeEvents } from "./syncLearning";

/** What a merge changed, for what the store does after it. */
export interface Merged {
  /** Rows or learning events: the study data, the plan and the cards may differ (an open learning session plans again). */
  data: boolean;
  /** Documents another device acknowledged. */
  documents: boolean;
  /** The profile arrived from another device: a fresh install skips its first start. */
  onboarded: boolean;
  /**
   * Another device writes this device's folder under the same id: this one took a new id and
   * writes nothing in this sync.
   */
  renamed: boolean;
}

/**
 * `complete`: everything there was to read and write was; false: the rest waits for the next sync, which should come soon. `due`:
 * when the next one should come at the latest although all is done now (`Carried.due`).
 */
export type SyncOutcome =
  | { kind: "skipped" }
  | { kind: "unavailable" }
  | { kind: "synced"; merged: Merged; complete: boolean; due: number | null };

export { syncing } from "./syncFiles";

/** No covered state: every state this device holds that its file doesn't is written. */
const UNCOVERED: Covered = { lost: [], coveredState: null, covering: null };

export async function setSync(rt: Runtime, key: SyncKey, patch: Partial<SyncValues>): Promise<void> {
  await setDevice(rt, key, { ...rt.device[key], ...patch });
}

/**
 * `until`: no read ends after it (the background task's time); what is left is read at the next sync. `key`: the device value
 * holding this backend's switch and marks, `sync` for iCloud. `carry` false: the app before carrying, which writes no other
 * device's file (the tests' older app). `write` false: only what the others changed is taken in, as when this device's own file
 * didn't come; its own files wait for the sync that is due for them.
 */
export async function runSync(
  rt: Runtime,
  backend: SyncBackend,
  until: number | null = null,
  key: SyncKey = "sync",
  { carry = true, write = true }: { carry?: boolean; write?: boolean } = {},
): Promise<SyncOutcome> {
  if (!syncing(rt, key)) return { kind: "skipped" };
  const set = (patch: Partial<SyncValues>) => setSync(rt, key, patch);
  const availability = await backend.availability();
  const sameAccount = availability.kind === "ready" && rt.device[key].account === availability.account;
  const held = sameAccount ? rt.device[key].listed : null;
  const answer = availability.kind === "ready" ? await backend.list(held?.seq ?? null) : availability;
  // Told nothing changed since the listing this device holds, it takes that listing (with its own writes since).
  const listing: SyncListing | null =
    answer.kind === "listing"
      ? {
          files: answer.files,
          complete: answer.complete,
          seq: answer.seq,
          ...(answer.devices !== undefined ? { devices: answer.devices, open: answer.open === true } : {}),
        }
      : answer.kind === "unchanged"
        ? held
        : null;
  if (listing === null) {
    await set({ problem: (answer.kind === "unavailable" ? answer.reason : undefined) ?? "unavailable" });
    return { kind: "unavailable" };
  }
  // Another iCloud account's files are other files: everything is read and written again. An app that reads the files
  // differently from the one that marked them reads every file again; without the marks of what it read it can't tell a folder
  // lost since, so the covered state, which rests on those files, goes too. Both go before anything is read, so a sync cut short
  // (an own file that didn't come) leaves no mark of the other account or the older app behind. What this device learnt of the
  // other devices' files (`carried` and the rest) goes with the marks: nothing of the old files licenses a write of the new ones.
  if (availability.kind === "ready" && !sameAccount) {
    await set({
      ...NO_OWN_FILES,
      ...NO_CARRIED,
      account: availability.account,
      read: {},
      listed: null,
      format: SYNC_FORMAT,
    });
  } else if (rt.device[key].format !== SYNC_FORMAT) {
    await set({ read: {}, format: SYNC_FORMAT, coveredState: null, carried: {} });
  } else if (rt.device[key].carried === null) {
    // The update to carrying: what each other device's file held when it was last read, from the marks.
    const seeded = await seedCarried(rt, key, rt.device[key].read);
    await set({ carried: seeded.carried, read: without(rt.device[key].read, seeded.dropped) });
  }
  const stored = rt.device[key];
  const me = rt.device.deviceId;
  const reading = { sha256: rt.deps.sha256, waitMs: readWait(() => rt.deps.clock.now(), until), key };
  const incoming = await readChanged(backend, listing.files, stored.read, me, reading);
  // Demo mode entered or the switch turned off while reading: nothing goes into the database or out.
  if (!syncing(rt, key)) return { kind: "skipped" };
  // This device's own state file came in bytes that aren't it (the relay's) and counts as read: it carries none of this device's
  // rows, so what this device wrote or left covered there goes, and the state is written whole, in this sync or the next.
  const marks = incoming.ownStateUnreadable ? { ...stored, wroteState: null, coveredState: null } : stored;
  // This device's own state file holds what it never wrote: another device writes this folder under the same id.
  const foreign =
    incoming.ownState !== null &&
    marks.wroteState !== null &&
    ![marks.wroteState, marks.writingState].includes(incoming.ownState);
  // The covered state rests on the other devices' files as this device read them: with one of them gone or gone back it doesn't
  // any more. It goes in the same step as the marks of what was read, also when no own file is written in this sync (its own one
  // didn't come), so the next sync writes the state whole. A backend whose writes cost nothing (iCloud) has none: this device
  // writes its state file after every merge that changed it.
  const { lost, coveredState, covering } =
    foreign || !backend.skipEchoWrites ? UNCOVERED : await covered(rt, key, marks, incoming, listing);
  const merged = await merge(rt, incoming, foreign ? newDeviceId(rt) : null);
  // What the reads showed of the other devices' months is recorded wherever their read marks are (`carry.ts`): a file marked read
  // isn't read again, so a lack it showed and nothing recorded would never be carried.
  const observe = (writes: boolean) =>
    carry
      ? carryFolders(rt, backend, {
          key,
          listing,
          months: incoming.months,
          devices: listing.devices ?? stored.devices,
          writes,
        })
      : null;
  if (merged.renamed) {
    const seen = await observe(false);
    if (!syncing(rt, key)) return { kind: "skipped" };
    await set({
      read: incoming.read,
      problem: null,
      notWhole: notWholeAfter(stored.notWhole, incoming.months, me),
      ...(seen ? seen.values : {}),
    });
    // Its files under the new id are still to be written.
    return { kind: "synced", merged, complete: false, due: null };
  }
  for (const path of lost) delete incoming.read[path];
  const own = {
    ...marks,
    key,
    covering,
    coveredState,
    read: incoming.read,
    months: incoming.months,
    starting: (hash: string) => set({ writingState: hash }),
  };
  const written = incoming.ownPending || !write ? null : await writeOwnFiles(rt, backend, own, listing);
  const fullNow = written?.refused === "full" || (await backend.full(me));
  // The other devices' files only once every own file that had to be written was, and there is room.
  const carried = await observe(written?.complete === true && !fullNow);
  const writes = [...(written?.writes ?? []), ...(carried?.writes ?? [])];
  const refused = written?.refused ?? carried?.refused ?? null;
  const full = fullNow || refused === "full";
  // Every file was listed and read, and every file that had to be written was.
  const carriedAll = carried === null || (carried.refused === null && !carried.failed && carried.dropped.length === 0);
  const complete = listing.complete && !incoming.pending && written?.complete === true && carriedAll;
  // Demo mode entered or the switch turned off while writing: no marks over what that left.
  if (!syncing(rt, key)) return { kind: "skipped" };
  await set({
    // This device holds what it wrote: a file at the version the backend answered isn't read back.
    read: without({ ...incoming.read, ...ownVersions(writes) }, carried?.dropped ?? []),
    listed: nextListing(listing, writes),
    ...(written
      ? { wroteState: written.wroteState, coveredState: written.coveredState, wroteMonths: written.wroteMonths }
      : { wroteState: marks.wroteState, coveredState }),
    ...(carried ? carried.values : {}),
    notWhole: notWholeAfter(stored.notWhole, incoming.months, me),
    lastSyncAt: complete ? rt.deps.clock.now() : marks.lastSyncAt,
    ...(listing.devices !== undefined ? { devices: listing.devices, open: listing.open === true } : {}),
    // The backend's refusal of this device first (a write's, then a read's), then no room, then a newer app's files.
    problem:
      refused === "removed" || refused === "paused" || refused === "writes-paused"
        ? refused
        : (incoming.refused ?? (full ? "full" : incoming.newer ? "newer-app" : null)),
  });
  // Left unwritten on purpose, it has got through once all is read.
  const through = complete || (!write && listing.complete && !incoming.pending && refused === null);
  return { kind: "synced", merged, complete: through, due: carried?.due ?? null };
}

const ownVersions = (writes: readonly OwnWrite[]): Record<string, string> =>
  Object.fromEntries(writes.flatMap((one) => (one.version === null ? [] : [[markOf(one), one.version]])));

const without = (read: Readonly<Record<string, string>>, marks: readonly string[]): Record<string, string> =>
  Object.fromEntries(Object.entries(read).filter(([mark]) => !marks.includes(mark)));

/**
 * The listing the next sync asks with (`SyncValues.listed`): this one with this device's writes (its own, then those it carried) in it, while each write's number
 * is one above the one before (it was the only change). Null after a write that answered more (another device wrote meanwhile:
 * the next listing is a full one, so that file isn't hidden), for a listing that wasn't complete (kept, it would hide the files it
 * left out behind every `unchanged`) and for a backend without numbers (iCloud).
 */
function nextListing(listing: SyncListing, writes: readonly OwnWrite[]): SyncListing | null {
  if (listing.seq === null || !listing.complete) return null;
  let seq = listing.seq;
  const files = new Map(listing.files.map((file) => [markOf(file), file]));
  for (const one of writes) {
    if (one.seq !== seq + 1 || one.version === null) return null;
    seq = one.seq;
    files.set(markOf(one), { device: one.device, name: one.name, version: one.version });
  }
  return { files: [...files.values()], complete: true, seq };
}

/** An acknowledgment's value, `{ seenAt, seenSha }`; null when it isn't one. */
function seenOf(row: SyncRow): { seenAt: number; seenSha: string | null } | null {
  let value: unknown;
  try {
    value = JSON.parse(row.value);
  } catch {
    return null;
  }
  if (
    !isRecord(value) ||
    typeof value.seenAt !== "number" ||
    !(typeof value.seenSha === "string" || value.seenSha === null)
  )
    return null;
  return { seenAt: value.seenAt, seenSha: value.seenSha };
}

/**
 * The winning rows and the new events go into the database in one transaction, which compares with the rows as they are in it
 * and reads the student's data back into memory: a write queued meanwhile waits for it and comes after, so it is never
 * overwritten by an older row of another device, in the database or in memory. Acknowledgments go to the document store, which
 * compares each with the one it holds when it writes, also for a document this device doesn't list.
 */
async function merge(rt: Runtime, incoming: Incoming, renamed: string | null): Promise<Merged> {
  const onboardedBefore = rt.user.onboarded;
  const reloaded = await mergeWrite(rt, async (tx) => {
    const held = new Map((await allRows(tx)).map((row): [string, SyncRow] => [rowId(row), row]));
    const rows = rowsToApply(
      held,
      incoming.rows.filter((row) => row.kind !== SEEN_KIND),
    );
    const optionsBefore = await loadOptionVersions(tx);
    await putSyncedRows(tx, rows);
    if (rows.some((row) => row.kind === "board")) await takeLateEntries(tx, renamed ?? rt.device.deviceId);
    const events = await mergeEvents(tx, incoming.events, optionsBefore);
    // Before the commit: a write queued behind this transaction takes its stamp after what the merge took in (`rowWrite.ts`).
    rt.stamper.observe(Math.max(latestStamp(rows), events.latest));
    // From now on this device writes under the new id, its files anew on every backend; what it holds under the old one goes into
    // them too.
    if (renamed) {
      await saveDeviceValues(tx, renamedValues(rt, renamed));
      // Before the commit, as the stamps above: a write queued behind this transaction stamps under the new id.
      rt.stamper.rename(renamed);
    }
    if (!renamed && rows.length === 0 && events.added === 0 && !events.replayedAll)
      return { rows, events, renamed, state: null };
    const user = await loadUserState(tx);
    return { rows, events, renamed, state: { user, learning: await loadLearning(tx, renamed ?? rt.device.deviceId) } };
  });
  if (reloaded.renamed) rt.device = { ...rt.device, ...renamedValues(rt, reloaded.renamed) };
  if (reloaded.state) {
    rt.user = reloaded.state.user;
    rt.learning = reloaded.state.learning;
    await followProgramme(rt);
  }
  const seen: SyncRow[] = [];
  for (const row of mergeRows(incoming.rows.filter((one) => one.kind === SEEN_KIND)).values()) {
    const value = seenOf(row);
    if (value && (await rt.docs.store.applySeen({ id: row.key, ...value, t: row.t, by: row.device }))) seen.push(row);
  }
  if (seen.length > 0) await refreshDocumentsView(rt);
  rt.stamper.observe(latestStamp(seen));
  return {
    data: reloaded.state !== null,
    documents: seen.length > 0,
    onboarded: !onboardedBefore && rt.user.onboarded,
    renamed: reloaded.renamed !== null,
  };
}
