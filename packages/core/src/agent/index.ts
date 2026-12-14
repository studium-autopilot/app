/** The agent snapshot (AgentSnapshot v1): the contract the app uploads for the student's AI connector, its builder and reader. */
export * from "./types";
export { agentSnapshot, type AgentSnapshotInput } from "./build";
export { agentDeckStats } from "./cards";
export {
  isAgentChapterId,
  MAX_CHAPTER_IDS,
  parseChapterIds,
  resolveChapterId,
  type ChapterIdResolution,
  type ChapterIdsRead,
} from "./chapterIds";
export { isAgentDeckId, MAX_DECK_IDS, parseDeckIds, type DeckIdsRead } from "./deckIds";
export {
  AGENT_PLAN_ROW_LADDER,
  agentChapterRows,
  agentPlanSettings,
  fitChapterRows,
  type AgentChapterRows,
  type PlanRowsModule,
} from "./planRows";
export { centralDates, centralLessons } from "./central";
export { parseAgentSnapshot, type AgentSnapshotRead } from "./parse";
