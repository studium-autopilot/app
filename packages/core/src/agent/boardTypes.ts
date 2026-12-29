/** The student's own pages in the `AgentSnapshot`. */
import type { Board, BoardEntry, Span } from "../boards";

/** A page of the student's own (`core/boards`), as `agentBoards` shapes it. */
export interface AgentBoard {
  /** As the page stands, in the colour the student sees. */
  layout: Board;
  /** `offered`: an assistant proposed it and the student hasn't answered yet. */
  state: "offered" | "on";
  /** Entries recorded in all, of which `latest` holds the newest. */
  entries: number;
  /** The headline's and the figures' numbers as the page shows them; null where nothing was recorded. */
  figures: readonly { label: string; over?: Span; value: number | null }[];
  /** Newest first. */
  latest: readonly Pick<BoardEntry, "log" | "date" | "values">[];
  /** The checklists' items ticked now (today's or this week's for a repeating one), as `checklist/item`. */
  ticked?: readonly string[];
}
