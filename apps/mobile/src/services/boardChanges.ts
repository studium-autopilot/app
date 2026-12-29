/**
 * A change a linked assistant sent for one of the student's own pages (`PlanChange.board`, consent 9), applied in the caller's
 * transaction (`assistantChanges.ts`), and the way back. A new page only comes as a proposal, which the student takes or declines
 * on the page itself; nothing about it needs Rückgängig. On a page in use the layout changes and entries are added by themselves,
 * and the record keeps what was there. What the student changed or deleted after it was sent stays (`weighed`).
 */
import type { BoardChange } from "@studium-autopilot/connector/client";
import {
  berlinToday,
  boardLog,
  lostFields,
  MAX_BOARDS,
  pageId,
  readValues,
  tickedKeys,
  type Board,
  type BoardEntry,
  type Clock,
  type IsoDate,
} from "@studium-autopilot/core";
import * as repo from "../data/boardRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import { loadUserState } from "../data/userRepo";
import { byStudent, putSyncedRows, weighed, type Written } from "../data/userRows";
import type { AssistantChange, ChangedPage, PageLeft } from "../state/assistantChanges";
import { entryId, madeAt } from "./boardEntryId";
import { randomId } from "./randomId";

export interface BoardOutcome {
  /** What it did to a page in use; null when it did nothing there, or proposed a page. */
  record: ChangedPage | null;
  /** It did something, a proposal too. */
  changed: boolean;
  /** The page wasn't there any more, has changed since, or there is no room for another. */
  left: PageLeft | null;
  /** Entries the page doesn't take, as it now is. */
  missed: number;
}

export async function applyBoard(
  tx: SyncedTx,
  at: Stamp,
  change: BoardChange,
  {
    assistant,
    from,
    random,
    clock,
  }: { assistant: Written; from: AssistantChange["from"]; random: () => number; clock: Clock },
): Promise<BoardOutcome> {
  const write = weighed(assistant);
  const { entries = [] } = change;
  const today = berlinToday(clock);
  /** With a page that is gone or never came, its entries are too: only beside one that stays are they named. */
  const nothing = (left: PageLeft): BoardOutcome => ({
    record: null,
    changed: false,
    left,
    missed: left === "kept" ? entries.length : 0,
  });
  /** Those of the entries the page takes. A field the page got since they were sent may be missing, as in every entry made before. */
  const taken = (board: Board): BoardEntry[] =>
    entries.flatMap(({ log: id, date, values }, i) => {
      const log = boardLog(board, id);
      const read = log && readValues(log, values, true);
      return read && date <= today ? [{ id: entryId(at, random, i), log: id, date, values: read }] : [];
    });
  const held = (await repo.storedBoard(tx, change.id)) ?? (await repo.boardAskedAs(tx, change.id, from));
  if (!held) {
    // A newer app on another device gave the page a layout this one can't read: it isn't this change's to replace.
    if (await repo.holdsBoard(tx, change.id)) return nothing("kept");
    if (!change.layout || (await repo.goneSince(tx, change.id, from, assistant.at))) return nothing("gone");
    // The server counts the pages of the last upload, which knows nothing of the proposals waiting beside this one.
    if ((await loadUserState(tx)).boards.length >= MAX_BOARDS) return nothing("full");
    const board = { ...change.layout, id: pageId(change.id, randomId(random, 5)) };
    const offer = { board, from, entries: taken(board) };
    await repo.offerBoard(tx, offer, at, write, { id: change.id, from });
    return { record: null, changed: true, left: null, missed: entries.length - offer.entries.length };
  }
  const layout = change.layout && { ...change.layout, id: held.board.id };
  if (held.state === "offered") {
    const board = layout ?? held.board;
    const added = taken(board).slice(0, Math.max(0, MAX_OFFER_ENTRIES - held.entries.length));
    const offer = { board, from: layout ? from : held.from, entries: [...held.entries, ...added] };
    if (!(await repo.offerBoard(tx, offer, at, write))) return nothing("kept");
    return { record: null, changed: true, left: null, missed: entries.length - added.length };
  }
  let left: PageLeft | null = null;
  let relaid = false;
  if (layout && !same(layout, held.board)) {
    // The assistant read the page in the student's colour: only another one is its wish.
    const color = layout.color === held.board.color ? {} : { color: null };
    relaid =
      // The server asked what the layout would hide of the last upload; the student may have recorded something since.
      (change.replace === true || !hides(held, layout, today)) &&
      ((await repo.putBoard(tx, held.board.id, { board: layout, ...color }, at, write)) ||
        // The student chose a colour since: theirs stays, and the rest changes.
        (await repo.putBoard(tx, held.board.id, { board: layout, color: held.board.color }, at, write)));
    if (!relaid) left = "kept";
  }
  const added: string[] = [];
  for (const entry of taken(relaid && layout ? layout : held.board))
    if (await repo.putBoardEntry(tx, held.board.id, entry, at, write)) added.push(entry.id);
  const missed = entries.length - added.length;
  const changed = relaid || added.length > 0;
  if (!changed) return { record: null, changed, left, missed };
  return {
    changed,
    left,
    missed,
    record: {
      id: held.board.id,
      title: (relaid && layout ? layout : held.board).title,
      ...(relaid && layout ? { before: held.board, after: layout } : {}),
      added,
      at: at.at,
      by: at.by,
    },
  };
}

/** Entries that may wait in one proposal: it is a single row, written whole with each change. */
const MAX_OFFER_ENTRIES = 300;

/** Whether `layout` would no longer show something the student recorded. */
const hides = ({ board, entries }: repo.StoredBoard, layout: Board, today: IsoDate): boolean =>
  entries.length > 0 && lostFields(board, layout, tickedKeys(board, entries, today)).length > 0;

/**
 * After a sync's merge: gives a page in use the entries that still wait in its proposal (`lateEntries`). They count from when they
 * were made, so every device writes the same and a deletion made anywhere since stands.
 */
export async function takeLateEntries(tx: SyncedTx, device: string): Promise<void> {
  const late = await repo.lateEntries(tx);
  await putSyncedRows(
    tx,
    late.map(({ key, entry }) => ({
      kind: "boardEntry",
      key,
      value: JSON.stringify(entry),
      t: madeAt(entry.id),
      device,
      deleted: false,
      origin: "assistant",
    })),
  );
}

const same = (a: Board, b: Board) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Rückgängig, newest change first: the layout from before while the page still has the change's, and the entries the change added
 * go while they are as it left them. A page the student deleted since stays deleted.
 */
export async function undoBoards(
  tx: SyncedTx,
  at: Stamp,
  changes: readonly ChangedPage[],
): Promise<{ undone: number; kept: number }> {
  let undone = 0;
  let kept = 0;
  for (const change of changes) {
    const held = await repo.storedBoard(tx, change.id);
    if (held?.state !== "on") continue;
    if (change.before && change.after) {
      if (same({ ...held.board, color: change.after.color }, change.after)) {
        // A colour the student chose since stays theirs.
        const { color } = held.board.color === change.after.color ? change.before : held.board;
        await repo.putBoard(tx, change.id, { board: change.before, color }, at, byStudent(at));
        undone += 1;
      } else kept += 1;
    }
    for (const id of change.added) {
      if (!held.entries.some((entry) => entry.id === id)) continue;
      await repo.deleteBoardEntry(tx, change.id, id, at);
      undone += 1;
    }
  }
  return { undone, kept };
}
