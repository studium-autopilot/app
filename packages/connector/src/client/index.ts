/**
 * The app's entry to the connector (`@studium-autopilot/connector/client`): its calls to `/v1/*`, what their answers hold, the
 * sealing of its snapshot and the opening of a deck or a Lernplan change an AI client sent. It imports none of the server (OAuth, MCP, tools, the
 * store), so the app's bundle carries only this (`apps/connector/src/appClient.test.ts` checks the import graph).
 */
export {
  createLinkClient,
  type AppHttp,
  type AppHttpRequest,
  type Call,
  type Credential,
  type LinkClient,
} from "./linkClient";
export {
  CARD_QUEUE,
  CARDS_HEADER,
  DECK_DELETES_HEADER,
  DECKS_HEADER,
  DEFAULT_MAX_CONNECTIONS,
  FILES_HEADER,
  FILES_PATH,
  fileRequestsOf,
  linkClientData,
  MAX_PLAN_ENTRIES,
  MAX_SNAPSHOT_BYTES,
  PLAN_HEADER,
  type Connection,
  type LinkCreated,
  type ListedFileRequest,
  type PairingCode,
  type PlanEntry,
  type SentDeckEntry,
} from "./contract";
export {
  APP_SCHEME,
  APPROVAL_PATH,
  approvalTokenOf,
  isApprovalToken,
  type ApprovableKind,
  type ApprovalRequest,
} from "./approval";
export { sealSnapshot, type SealPlatform } from "../snapshotBlob";
export { openDeck, sealDeck, type OpenPlatform } from "../inbox/deckBlob";
export { DECK_DAYS, deckNotes, type DeckNote, type DeckPayload } from "../inbox/deckPayload";
export { openPlanChange, sealPlanChange } from "../plan/changeBlob";
export type { ChapterListChange } from "../plan/chapterListChange";
export { PLAN_CHANGE_DAYS, type PlanChange } from "../plan/planChange";
export { buildTextPack, type TextSource } from "../text/buildTextPack";
export { MAX_TEXT_PACK_BYTES } from "../text/textBlob";
export { buildCardPack } from "../cards/buildCardPack";
export { MAX_CARD_PACK_BYTES } from "../cards/cardPackCaps";
export type { CardsChange, ChangedNote } from "../cards/cardsChange";
export {
  CHUNK_FILE_BYTES,
  FILE_TYPES,
  MAX_FILE_BYTES,
  sealFile,
  type FileAbout,
  type FileSealPlatform,
  type FileType,
} from "../file/fileBlob";
export { openFileRequest, type FileRequest, type FileRequestOpen, type PageRange } from "../file/requestBlob";
export { sealPushTarget, type PushTarget } from "../file/pushTarget";
export { base64url, fromBase64url } from "../bytes";
export { OPEN_KIND, solveWork, workTermsOf, type WorkTerms } from "../attest/work";
export type { ClientKind } from "../store";
