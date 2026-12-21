export { isAllowedLink, linkHost, SOURCE_LINK_DOMAINS } from "./fields";
export { GROUP_LINK_DOMAINS } from "./schemas/sources";
export { CENTRAL_FILE_NAMES, parseManifest, type CentralFileName, type Manifest } from "./schemas/manifest";
export {
  CENTRAL_BASE_URL,
  CENTRAL_MAX_BYTES,
  fetchCentralData,
  type AppliedChecksums,
  type CentralFetchDeps,
  type CentralFetchResult,
  type CentralFileOutcomes,
  type FileOutcome,
  type HttpBytes,
} from "./fetch";
export { CENTRAL_READER_VERSION, readCentralFile, type CentralData, type CentralRead } from "./read";
export type { IsTeachingDay } from "./adaptV1/courses";
export { literatureOf } from "./adaptV1/literature";
export type {
  LiteratureWork,
  ModuleLiterature,
  SourceChannel,
  SourceChannelKind,
  SourceChannelStatus,
  SourceGroup,
  SourceGroupKind,
  SourceWebsite,
} from "./types";
