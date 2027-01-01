/** The student's study in their own Notion, in parts they pick: ILIAS's documents, their calendar, their to-dos. */
export {
  NOTION_VERSION,
  type Json,
  type NotionHttp,
  type NotionMethod,
  type NotionProblem,
  type NotionRequest,
  type StopReason,
} from "./client";
export {
  type EntryKind,
  type EntryRow,
  type FileRow,
  type NotionWords,
  type SourceName,
  type StudyRows,
  type TaskRow,
  type When,
} from "./model";
export { type Incoming, type TaskChange } from "./incoming";
export { afterLink, EMPTY_STATE, type NotionState } from "./state";
export { type NotionSyncDeps } from "./part";
export { syncNotion, type SyncEnd } from "./sync";
export { sendAs } from "./fileKinds";
export * from "./broker";
export { optionOf } from "./properties";
