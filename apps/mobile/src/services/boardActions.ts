/** Synced writes of the student's boards. Each reads the board as stored inside its transaction (`rowWrite.ts`). */
import { berlinToday, boardLog, readValues, tickId, type BoardEntry } from "@studium-autopilot/core";
import * as repo from "../data/boardRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import { loadUserState } from "../data/userRepo";
import type { BoardActions } from "../state/boards";
import type { Act } from "../state/learningActions";
import { entryId } from "./boardEntryId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

/** Runs the write, then shows the boards as the same transaction left them. */
async function write<T>(rt: Runtime, work: (tx: SyncedTx, at: Stamp) => Promise<T>): Promise<T> {
  const { result, boards } = await writeRows(rt, async (tx, at) => ({
    result: await work(tx, at),
    boards: (await loadUserState(tx)).boards,
  }));
  rt.user = { ...rt.user, boards };
  return result;
}

/** The page, once the student took it: a proposal takes nothing of theirs yet. */
async function inUse(tx: SyncedTx, id: string): Promise<repo.StoredBoard | undefined> {
  const held = await repo.storedBoard(tx, id);
  return held?.state === "on" ? held : undefined;
}

export function boardActions(act: Act): BoardActions {
  return {
    acceptBoard: act((rt, id) =>
      write(rt, async (tx, at) => {
        const held = await repo.storedBoard(tx, id);
        if (held?.state === "offered") await repo.acceptBoard(tx, held, at);
      }),
    ),
    deleteBoard: act((rt, id) => write(rt, (tx, at) => repo.deleteBoard(tx, id, at))),
    setBoardOnToday: act((rt, id, onToday) =>
      write(rt, async (tx, at) => {
        if (await inUse(tx, id)) await repo.putBoard(tx, id, { onToday }, at);
      }),
    ),
    setBoardColour: act((rt, id, color) =>
      write(rt, async (tx, at) => {
        if (await inUse(tx, id)) await repo.putBoard(tx, id, { color }, at);
      }),
    ),
    addBoardEntry: act((rt, id, log, values, date) => {
      const { clock, random } = rt.deps;
      const today = berlinToday(clock);
      return write(rt, async (tx, at): Promise<BoardEntry | null> => {
        const held = await inUse(tx, id);
        const into = held && boardLog(held.board, log);
        const read = into && readValues(into, values);
        if (!read || (date ?? today) > today) return null;
        const entry = { id: entryId(at, random), log, date: date ?? today, values: read };
        await repo.putBoardEntry(tx, id, entry, at);
        return entry;
      });
    }),
    deleteBoardEntry: act((rt, id, entry) => write(rt, (tx, at) => repo.deleteBoardEntry(tx, id, entry, at))),
    restoreBoardEntry: act((rt, id, entry) =>
      write(rt, async (tx, at) => {
        if (await inUse(tx, id)) await repo.putBoardEntry(tx, id, entry, at);
      }),
    ),
    setBoardTick: act((rt, id, checklist, item, done) => {
      const today = berlinToday(rt.deps.clock);
      return write(rt, async (tx, at) => {
        const held = await inUse(tx, id);
        const list = held?.board.blocks.find((block) => block.kind === "checklist" && block.id === checklist);
        if (list?.kind !== "checklist") return;
        const tick = { id: tickId(list, item, today), log: checklist, date: today, values: { done: done ? 1 : 0 } };
        await repo.putBoardEntry(tx, id, tick, at);
      });
    }),
  };
}
