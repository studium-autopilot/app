/**
 * The app's entry to the connector (`@studium-autopilot/connector/client`): its calls to `/v1/*`, what their answers hold, the
 * sealing of its snapshot and the opening of a deck or a Lernplan change an AI client sent. It imports none of the server (OAuth, MCP, tools, the
 * store), so the app's bundle carries only this (`apps/connector/src/appClient.test.ts` checks the import graph).
 */
export { createLinkClient, type AppHttp, type AppHttpRequest, type Attestation, type Call, type Contact, type Credential, type KindProof, type LinkClient } from "./linkClient";
export {
  DECKS_HEADER,
  DEFAULT_MAX_CONNECTIONS,
  FILES_HEADER,
  FILES_PATH,
  fileRequestsOf,
  linkClientData,
  MAX_PLAN_ENTRIES,
  MAX_SEALED_PLAN_BYTES,
  MAX_SNAPSHOT_BYTES,
  PLAN_HEADER,
  planEntriesOf,
  TEXT_PATH,
  type Connection,
  type LinkCreated,
  type LinkState,
  type ListedFileRequest,
  type PairingCode,
  type PlanEntry,
  type PlanEntryBlob,
  type SentDeckBlob,
  type SentDeckEntry,
} from "./contract";
export {
  APP_SCHEME,
  APPROVAL_PATH,
  approvalRequestOf,
  approvalTokenOf,
  isApprovalToken,
  type ApprovableKind,
  type ApprovalRefusal,
  type ApprovalRequest,
} from "./approval";
export { sealSnapshot, type SealPlatform } from "../snapshotBlob";
export { MAX_SEALED_DECK_BYTES, openDeck, sealDeck, type DeckOpen, type OpenPlatform } from "../inbox/deckBlob";
export { DECK_DAYS, deckNotes, MAX_DECK_TITLE, type DeckNote, type DeckPayload, type PayloadNote } from "../inbox/deckPayload";
export { openPlanChange, sealPlanChange, type PlanChangeOpen } from "../plan/changeBlob";
export { AGENT_SHARES, PLAN_CHANGE_DAYS, readPlanChange, type PlanChange } from "../plan/planChange";
export { buildTextPack, MAX_PAGE_CHARS, type BuiltTextPack, type TextSource } from "../text/buildTextPack";
export { MAX_TEXT_PACK_BYTES } from "../text/textBlob";
export { CHUNK_FILE_BYTES, FILE_TYPES, MAX_FILE_BYTES, sealFile, type FileAbout, type FileSealPlatform, type FileType } from "../file/fileBlob";
export { openFileRequest, type FileRequest, type FileRequestOpen, type PageRange } from "../file/requestBlob";
export { sealPushTarget, type PushTarget } from "../file/pushTarget";
export { base64url, fromBase64, fromBase64url } from "../bytes";
export { OPEN_KIND, solveWork, WORK_SLICE, workTermsOf, type WorkTerms } from "../attest/work";
export type { ClientKind } from "../store";
