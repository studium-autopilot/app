/** The boards' action contract (`store.ts`): pages the student's assistant described and the student fills. */
import type { BoardColour, BoardEntry, IsoDate } from "@studium-autopilot/core";
import type { StoredBoard } from "../data/boardRepo";

export type BoardView = StoredBoard;

export interface BoardActions {
  /** Takes the page an assistant proposed; its headline goes on Heute where it has one. */
  acceptBoard(id: string): Promise<void>;
  /** Declines a proposed page, or deletes one with everything recorded in it. */
  deleteBoard(id: string): Promise<void>;
  setBoardOnToday(id: string, onToday: boolean): Promise<void>;
  setBoardColour(id: string, color: BoardColour): Promise<void>;
  /** Records an entry for a day, by default today; null when the log doesn't take these values or the day is yet to come. */
  addBoardEntry(
    id: string,
    log: string,
    values: Readonly<Record<string, unknown>>,
    date?: IsoDate,
  ): Promise<BoardEntry | null>;
  deleteBoardEntry(id: string, entryId: string): Promise<void>;
  /** Puts a deleted entry back as it was. */
  restoreBoardEntry(id: string, entry: BoardEntry): Promise<void>;
  setBoardTick(id: string, checklist: string, item: string, done: boolean): Promise<void>;
}
