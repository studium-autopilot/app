/** Document sync: ILIAS files mirrored into `Documents/` in the ILIAS tree, with new and new-version state. */
export { syncDocuments, type SyncProgress } from "./sync";
export { downloadDocument, type DownloadDocumentResult } from "./tap";
export type { Attention } from "./attention";
export type { Transfers } from "./transfers";
export { finishMoveAfterLaunch, recoverAfterLaunch, recoverAfterRestore, removeDownloads } from "./localFiles";
export { sameContent } from "./syncedFile";
export { ownFilePath, ownFiles } from "./ownFiles";
export { createPlacing, type Placing } from "./placing";
export {
  MIRROR_MAX_BYTES,
  manifestFile,
  mirrorCandidates,
  mirrorDocuments,
  mirrorEntry,
  mirrorManifest,
  readManifest,
  stillListed,
  withinMirrorLimit,
  type ManifestFile,
  type MirrorCandidate,
  type MirrorDocuments,
  type MirrorEntry,
} from "./mirrorManifest";
export {
  keepOnServer,
  mineAfter,
  mineBefore,
  notNamed,
  underNewIds,
  type MirrorMine,
  type MirrorUnnamed,
} from "./mirrorKeep";
export { planMirror } from "./mirrorPlan";
export { nameKey } from "./names";
export { rowsInWeek } from "./weekPlan";
export {
  MARK_END,
  MARK_START,
  searchDocuments,
  updateSearchIndex,
  type IndexedPage,
  type SearchIndex,
  type Snippet,
} from "./search";
export { iliasMemberships, myIliasGroups, objectModules, type IliasGroup } from "./courseInfo";
export { documentsView, markSeen } from "./queries";
export type { ChangeView, DocumentView, FolderEntry, FolderView, ItemView } from "./views";
export { markChangesSeen } from "./textChanges";
export type { DiffRun, UnitChange } from "./textDiff";
export { pageSections } from "./pageSections";
export type { ItemFacts } from "./itemFacts";
export type { FolderReport, SyncReport, SyncStop } from "./report";
export { EMPTY_SYNC_STATE, type DocumentStore } from "./store";
export { TEMP_DIR, type FileSystem, type PageTexts } from "./fileSystem";
export type {
  ChangeKind,
  ChangeRow,
  ContainerRow,
  CourseRow,
  DocumentRow,
  DocumentStateRow,
  GroupRow,
  ItemRow,
  NewVersion,
  PageKeysRow,
  SyncStateRow,
} from "./types";
