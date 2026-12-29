/**
 * The student's boards in `user_row`: one row per board and one per entry, so entries made on two devices both stay and an
 * assistant's new layout never touches what was recorded. The app gives each page its id: assistants pick theirs, and two devices
 * would each hold another "gym" under one key. A proposal waits with its entries in a field of its own (`offer`) and becomes the page
 * (`board`) once the student takes it, so taking it on one device and declining it on another keeps it whole. The student's own
 * choices (`color`, `onToday`) stand beside the layout, and each part of the row merges on its own (core `records.ts`). A board is
 * read again on the way out (`readBoard`): one an older or newer app stored that this one can't draw is left out, its rows stay.
 */
import {
  BOARD_COLOURS,
  readBoard,
  readEntry,
  type Board,
  type BoardColour,
  type BoardEntry,
} from "@studium-autopilot/core";
import type { Connection } from "@studium-autopilot/connector/client";
import type { Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";
import { parseJson } from "./db";
import {
  allRows,
  byStudent,
  deleteRow,
  isRecord,
  liveRows,
  putRow,
  syncRow,
  type RowEntry,
  type Write,
} from "./userRows";

/** The connection that made a page; null when the listing no longer named it. */
export type BoardSender = Pick<Connection, "client" | "kind"> | null;

const KINDS: readonly Connection["kind"][] = ["web", "local", "registered"];
function senderOf(value: unknown): BoardSender {
  if (!isRecord(value) || typeof value.client !== "string") return null;
  const kind = KINDS.find((known) => known === value.kind);
  return kind ? { client: value.client, kind } : null;
}

export interface BoardRow {
  /** The assistant's layout; as read, in the colour the student chose instead of the assistant's. */
  board: Board;
  /** `offered` until the student takes the page. */
  state: "offered" | "on";
  from: BoardSender;
  /** Its headline stands on Heute. */
  onToday: boolean;
}

export interface StoredBoard extends BoardRow {
  entries: readonly BoardEntry[];
}

const entryKey = (board: string, entry: string) => `${board}/${entry}`;

const entriesOf = (value: unknown): BoardEntry[] =>
  Array.isArray(value) ? value.flatMap((one) => readEntry(one) ?? []) : [];

export function boardsOf(boards: readonly RowEntry[], entries: readonly RowEntry[]): StoredBoard[] {
  const byBoard = new Map<string, BoardEntry[]>();
  for (const row of entries) {
    const entry = readEntry(row.value);
    const board = row.key.slice(0, row.key.indexOf("/"));
    if (!entry) continue;
    const held = byBoard.get(board);
    if (held) held.push(entry);
    else byBoard.set(board, [entry]);
  }
  return boards.flatMap((row): StoredBoard[] => {
    if (!isRecord(row.value)) return [];
    const { from, onToday, color } = row.value;
    const used = row.value.board !== undefined;
    const offer = isRecord(row.value.offer) ? row.value.offer : {};
    const read = readBoard(used ? row.value.board : offer.board);
    if (read.kind !== "ok") return [];
    const chosen = BOARD_COLOURS.find((name) => name === color);
    return [
      {
        board: chosen ? { ...read.board, color: chosen } : read.board,
        state: used ? "on" : "offered",
        from: senderOf(used ? from : offer.from),
        onToday: onToday === true,
        entries: used ? (byBoard.get(row.key) ?? []) : entriesOf(offer.entries),
      },
    ];
  });
}

interface BoardParts {
  /** Null: the page was deleted. */
  board: Board | null;
  from: BoardSender;
  onToday: boolean;
  /** Null: the assistant's colour again. */
  color: BoardColour | null;
  offer: BoardOffer | null;
  /** The id its assistant gave it, and which one: until the next upload the assistant knows the page by no other. */
  asked: { id: string; from: BoardSender };
}

export interface BoardOffer {
  board: Board;
  from: BoardSender;
  entries: readonly BoardEntry[];
}

/** Writes parts of a board's row; those it doesn't name stay, and null clears one. */
async function putParts(
  db: SyncedTx,
  id: string,
  parts: Partial<BoardParts>,
  at: Stamp,
  write: Write = byStudent(at),
): Promise<boolean> {
  const held = (await liveRows(db, "board")).find((row) => row.key === id);
  const value = { ...(isRecord(held?.value) ? held.value : {}), ...parts };
  const kept = Object.entries(value).filter(([part, one]) => one !== null || part === "from");
  return putRow(db, "board", id, Object.fromEntries(kept), at, write);
}

/** Changes a page in use. It says nothing of whether the page is still there: another device may have deleted it. */
export const putBoard = (
  db: SyncedTx,
  id: string,
  patch: { board?: Board } & Partial<Pick<BoardParts, "color" | "onToday">>,
  at: Stamp,
  write: Write = byStudent(at),
): Promise<boolean> => putParts(db, id, patch, at, { ...write, parts: true });

/** Proposes a page, or changes one still proposed; `asked` for a new one. */
export const offerBoard = (
  db: SyncedTx,
  offer: BoardOffer,
  at: Stamp,
  write?: Write,
  asked?: BoardParts["asked"],
): Promise<boolean> => putParts(db, offer.board.id, { offer, ...(asked ? { asked } : {}) }, at, write);

/** The student takes a proposed page, with the entries it came with. */
export async function acceptBoard(db: SyncedTx, { board, from, entries }: StoredBoard, at: Stamp): Promise<void> {
  await putParts(db, board.id, { board, from, onToday: board.headline !== undefined, offer: null }, at);
  for (const entry of entries) await putBoardEntry(db, board.id, entry, at);
}

/** A page as it is, in use or proposed (the demo's). */
export async function addBoard(db: SyncedTx, page: StoredBoard, at: Stamp): Promise<void> {
  const { board, state, from, onToday, entries } = page;
  if (state === "offered") await offerBoard(db, { board, from, entries }, at);
  else {
    await putParts(db, board.id, { board, from, onToday }, at);
    for (const entry of entries) await putBoardEntry(db, board.id, entry, at);
  }
}

/** Whether a page in use has this id, also one a newer app stored that this one can't read. */
export async function holdsBoard(db: SyncedTx, id: string): Promise<boolean> {
  return (await liveRows(db, "board")).some(
    (row) => row.key === id && isRecord(row.value) && row.value.board !== undefined,
  );
}

const askedAs = (value: unknown, id: string, from: BoardSender): boolean =>
  isRecord(value) &&
  isRecord(value.asked) &&
  value.asked.id === id &&
  JSON.stringify(senderOf(value.asked.from)) === JSON.stringify(from);

/** The one page `from` knows by the id it gave it; none when there are several, as after two devices met. */
export async function boardAskedAs(db: SyncedTx, id: string, from: BoardSender): Promise<StoredBoard | undefined> {
  const rows = (await liveRows(db, "board")).filter((row) => askedAs(row.value, id, from));
  const pages = boardsOf(rows, await liveRows(db, "boardEntry"));
  return pages.length === 1 ? pages[0] : undefined;
}

/** Whether the student declined or deleted the page of this id after `sent`, by the app's id or the one `from` gave it. */
export async function goneSince(db: SyncedTx, id: string, from: BoardSender, sent: number): Promise<boolean> {
  return (await allRows(db)).some((row) => {
    if (row.kind !== "board" || (row.effectiveAt ?? row.t) <= sent) return false;
    const value = parseJson<unknown>(row.value, null);
    if (row.key !== id && !askedAs(value, id, from)) return false;
    return row.deleted || (isRecord(value) && value.board === undefined && value.offer === undefined);
  });
}

export async function putBoardEntry(
  db: SyncedTx,
  board: string,
  entry: BoardEntry,
  at: Stamp,
  write: Write = byStudent(at),
): Promise<boolean> {
  return putRow(db, "boardEntry", entryKey(board, entry.id), entry, at, write);
}

export async function deleteBoardEntry(db: SyncedTx, board: string, entry: string, at: Stamp): Promise<void> {
  await deleteRow(db, "boardEntry", entryKey(board, entry), at);
}

/**
 * A page in use goes with everything recorded in it. A proposal is only declined: its row stays, so the page does too where the
 * student took it on another device.
 */
export async function deleteBoard(db: SyncedTx, board: string, at: Stamp): Promise<void> {
  if (!(await holdsBoard(db, board))) {
    await putParts(db, board, { offer: null }, at);
    return;
  }
  for (const row of await liveRows(db, "boardEntry"))
    if (row.key.startsWith(entryKey(board, ""))) await deleteRow(db, "boardEntry", row.key, at);
  // Its layout too: a device that still shows the proposal may write to the row later, which would bring the page back empty.
  await putParts(db, board, { board: null, offer: null }, at);
  await deleteRow(db, "board", board, at);
}

/**
 * Entries an assistant added to a proposal on one device after the student took the page on another: once the two met, the page is
 * in use and they still wait in the proposal, with no row of their own. One the student deleted has its tombstone.
 */
export async function lateEntries(db: SyncedTx): Promise<{ key: string; entry: BoardEntry }[]> {
  const late: { key: string; entry: BoardEntry }[] = [];
  for (const { key, value } of await liveRows(db, "board")) {
    if (!isRecord(value) || value.board === undefined || !isRecord(value.offer)) continue;
    for (const entry of entriesOf(value.offer.entries)) {
      const row = entryKey(key, entry.id);
      if (!(await syncRow(db, "boardEntry", row))) late.push({ key: row, entry });
    }
  }
  return late;
}

/** One board as stored now, for a write that builds on it. */
export async function storedBoard(db: SyncedTx, id: string): Promise<StoredBoard | undefined> {
  const rows = (await liveRows(db, "board")).filter((row) => row.key === id);
  return boardsOf(rows, await liveRows(db, "boardEntry"))[0];
}
