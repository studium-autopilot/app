/** The agent snapshot (AgentSnapshot v1): the contract the app uploads for the student's AI connector, its builder and reader. */
export * from "./types";
export type { AgentBoard } from "./boardTypes";
export { agentKnown, agentSnapshot, type AgentSnapshotInput } from "./build";
export { agentBoards, type BoardSource } from "./boards";
export { agentDeckStats } from "./cards";
export {
  isAgentChapterId,
  MAX_CHAPTER_IDS,
  parseChapterIds,
  resolveChapterId,
  type ChapterIdResolution,
  type ChapterIdsRead,
} from "./chapterIds";
export {
  isAgentDeckId,
  isAgentNoteId,
  MAX_DECK_IDS,
  MAX_NOTE_IDS,
  parseDeckIds,
  parseNoteIds,
  type DeckIdsRead,
} from "./deckIds";
export {
  AGENT_LADDER,
  AGENT_LADDER_WITHOUT_ROWS,
  agentChapterRows,
  agentPlanSettings,
  fitSnapshot,
  type AgentChapterRows,
  type AgentRung,
  type PlanRowsModule,
} from "./planRows";
export { centralDates, centralLessons } from "./central";
export { parseAgentSnapshot, type AgentSnapshotRead } from "./parse";
