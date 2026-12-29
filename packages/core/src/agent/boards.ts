/**
 * The student's boards for the snapshot (consent 9): each layout as it stands, every number worked out on the device as its page
 * shows it, and the latest entries, so an assistant answers from the figures the student sees and never sums a cut list itself.
 */
import { boardLog, byDate, figureValue, tickedKeys, type Board, type BoardEntry, type BoardFigure } from "../boards";
import type { IsoDate } from "../time/isoDate";
import type { AgentBoard } from "./boardTypes";

/** A board as the app holds it. */
export interface BoardSource {
  board: Board;
  state: "offered" | "on";
  entries: readonly BoardEntry[];
}

const figuresOf = ({ headline, blocks }: Board): BoardFigure[] => [
  ...(headline ? [headline] : []),
  ...blocks.flatMap((block) => (block.kind === "figures" ? block.items : [])),
];

/** `entries`: how many entries all boards' lists may hold together (a rung of the size ladder), shared evenly, the newest kept. */
export function agentBoards(boards: readonly BoardSource[], today: IsoDate, entries: number): AgentBoard[] {
  const each = Math.floor(entries / Math.max(1, boards.length));
  return boards.map(({ board, state, entries: all }) => {
    const recorded = byDate(all.filter((entry) => boardLog(board, entry.log))).reverse();
    const ticked = tickedKeys(board, all, today);
    return {
      layout: board,
      state,
      entries: recorded.length,
      figures: figuresOf(board).map((figure) => ({
        label: figure.label,
        ...(figure.over ? { over: figure.over } : {}),
        value: figureValue(figure, all, today),
      })),
      latest: recorded.slice(0, each).map(({ log, date, values }) => ({ log, date, values })),
      ...(ticked.length ? { ticked } : {}),
    };
  });
}
