/**
 * When this device's state file needn't be written after a merge (docs/sync.md › Files): every row it would hold is one it held
 * while its file carried it, or one this sync read from the state file that answers for that row (`answers`). The state it then
 * holds unwritten is the covered state (`SyncValues.coveredState`), and it rests on those files still holding what they held. A
 * device's file only grows, since it writes every row it holds, except where this device can see it: a folder lost (a complete
 * listing no longer has it), and a file read again that no longer holds, or holds in a version that loses, a row it answers for
 * (two devices with one id, of whose writes the cloud kept the older, docs/sync.md › One id on two devices; an acknowledgment that
 * left with its document; a file this app can't read). Either ends the covered state, and the state is written whole at this sync
 * or the next. A row is covered by the same file that is watched for it, so no file it rests on can go back unseen. Only for a
 * backend that skips echo writes (`SyncBackend.skipEchoWrites`, the relay); iCloud writes after every merge.
 */
import { mergeRows, rowsToApply, STATE_FILE, type SyncRow } from "@studium-autopilot/core";
import type { SyncValues } from "../../data/deviceRepo";
import type { Runtime } from "../runtime";
import type { SyncListing } from "./backend";
import { markOf, ownRows, ownState, versionKey, type Incoming } from "./syncFiles";

export interface Covered {
  /** Other devices' state files this device read and a complete listing no longer has: their read marks go. */
  lost: string[];
  /**
   * `SyncValues.coveredState` after this sync's reads: null once one of the files it rests on is gone or went back, or once this
   * sync read another device's state file while this device held another state (that file wasn't checked against it).
   */
  coveredState: string | null;
  /**
   * The versions of the rows this backend's files carry, when the state this device holds before the merge is one they carry
   * (it wrote it there, or it is still covered) and this sync read another device's rows: those rows and the ones this sync
   * read from the file that answers for them. Null otherwise (a write of the student's not yet uploaded, rows merged from another
   * backend): `OwnFiles.covering`.
   */
  covering: Set<string> | null;
}

/** What this sync's reads leave of the covered state, before the merge. */
export async function covered(
  rt: Runtime,
  marks: SyncValues,
  incoming: Incoming,
  listing: SyncListing,
): Promise<Covered> {
  const me = rt.device.deviceId;
  const lost = lostStates(incoming.read, listing, me);
  if (incoming.states.length === 0)
    return { lost, coveredState: lost.length > 0 ? null : marks.coveredState, covering: null };
  const held = await ownRows(rt);
  const { hash } = await ownState(rt, held);
  const answer = answers(incoming.read, me);
  // Only a covered state rests on other devices' files: one this device wrote is in its own file. A covered state this device
  // doesn't hold now (a write of the student's since) wasn't checked against the files read here, so it goes.
  const shaken = lost.length > 0 || hash !== marks.coveredState || wentBack(held, incoming.states, answer);
  const coveredState = shaken ? null : marks.coveredState;
  const carried = hash === marks.wroteState || hash === coveredState;
  if (lost.length > 0 || !incoming.othersRows || !carried) return { lost, coveredState, covering: null };
  const read = incoming.states.flatMap(({ device, rows }) => rows.filter((row) => answer(device, row)));
  return { lost, coveredState, covering: new Set([...held, ...read].map(versionKey)) };
}

/**
 * Another device's state files this device read and a complete listing no longer has (a folder lost): rows merged from them may
 * be in no file now, so this sync writes this device's state whole. Their marks go, so that happens once.
 */
function lostStates(read: Readonly<Record<string, string>>, listing: SyncListing, me: string): string[] {
  if (!listing.complete) return [];
  const listed = new Set(listing.files.map(markOf));
  return Object.keys(read).filter(
    (path) => path.endsWith(`/${STATE_FILE}`) && !path.startsWith(`${me}/`) && !listed.has(path),
  );
}

/**
 * Whether the state file of `device` answers for `row`, given what this device has read (`Incoming.read`): the state file of the
 * device the row names, once this device has read it; for a device whose state file it hasn't read (none on this backend: bridged
 * from the other one, or its folder lost; or one not read yet), every device's state file, until it reads that device's own, which
 * is then checked like any other. A row read from a third device's file isn't answered for: the file of the device it names may
 * never have held that version (a profile merged field by field names the device of its latest field, an acknowledgment a
 * successor took over names the device that acknowledged the predecessor, a bridged row's device may keep an older file here) or
 * may have gone back already. A row that names this device: its own file holds this device's rows.
 */
function answers(read: Readonly<Record<string, string>>, me: string): (device: string, row: SyncRow) => boolean {
  const filed = new Set(
    Object.keys(read)
      .filter((path) => path.endsWith(`/${STATE_FILE}`))
      .map((path) => path.slice(0, path.indexOf("/"))),
  );
  return (device, row) => row.device !== me && (row.device === device || !filed.has(row.device));
}

/**
 * Whether a state file of another device read in this sync went back: it doesn't hold, or holds in a version that doesn't win over
 * it, a row this device holds that the file answers for. A row this device holds at a version no file answering for it held (its
 * own merge of a profile, its own successor's acknowledgment) is in its own file; where such a file lacks it, this device writes
 * once more than needed, never too few.
 */
function wentBack(
  held: readonly SyncRow[],
  states: Incoming["states"],
  answer: (device: string, row: SyncRow) => boolean,
): boolean {
  return states.some(({ device, rows }) => {
    const owed = held.filter((row) => answer(device, row));
    return rowsToApply(mergeRows(rows), owed).length > 0;
  });
}
