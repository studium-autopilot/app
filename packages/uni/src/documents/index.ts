/** Document sync: ILIAS files mirrored into `Documents/` in the ILIAS tree, with new and new-version state. Spec: docs/documents.md. */
export { syncDocuments, type SyncBudget, type SyncDeps, type SyncProgress } from "./sync";
export { downloadDocument, type DownloadDocumentDeps, type DownloadDocumentResult } from "./tap";
export { recoverAfterLaunch, recoverAfterRestore, removeDownloads } from "./localFiles";
export { sameContent } from "./syncedFile";
export { ownFilePath, ownFiles, type OwnFile, type OwnFilesDeps } from "./ownFiles";
export {
  MIRROR_FORMAT,
  MIRROR_MAX_BYTES,
  mirrorCandidates,
  mirrorEntry,
  mirrorManifest,
  readManifest,
  type MirrorCandidate,
  type MirrorEntry,
} from "./mirrorManifest";
export { manifestFor, MIRROR_BYTES_PER_SECOND, planMirror, type MirrorPlan, type MirrorPlanInput } from "./mirrorPlan";
export { nameKey } from "./names";
export { rowsInWeek, type DatedRow } from "./weekPlan";
export {
  foldForSearch,
  MARK_END,
  MARK_START,
  searchDocuments,
  updateSearchIndex,
  type IndexedPage,
  type SearchHit,
  type SearchIndex,
  type SearchResult,
  type Snippet,
} from "./search";
export { iliasMemberships, myIliasGroups, objectModules, type IliasGroup } from "./courseInfo";
export { documentsView, markFolderSeen, markSeen } from "./queries";
export type {
  ChangeView,
  CoursePageView,
  DocumentView,
  DocumentsView,
  FolderEntry,
  FolderView,
  ItemView,
  ModuleFolderView,
  Tally,
} from "./views";
export { markChangesSeen, type ChangeMark } from "./textChanges";
export type { DiffRun, RunMark, UnitChange, UnitKind } from "./textDiff";
export { pageSections, type PageSection } from "./pageSections";
export type { ItemFacts } from "./itemFacts";
export type { FolderReport, SyncReport, SyncStop } from "./report";
export { createMemoryDocumentStore, EMPTY_SYNC_STATE, type DocumentStore, type MemoryDocumentStore } from "./store";
export { TEMP_DIR, type DirectoryEntry, type FileSystem, type PageTexts } from "./fileSystem";
export type {
  ChangeKind,
  ChangeRow,
  ContainerRow,
  ContainerType,
  CourseRow,
  DocumentRow,
  DocumentStateRow,
  DocumentStatus,
  DownloadProblem,
  FileState,
  GroupRow,
  ItemRow,
  ListingProblem,
  NewVersion,
  PageKeysRow,
  PageRange,
  SyncStateRow,
} from "./types";
