/**
 * The Studium Autopilot connector: an MCP server over the student's sealed agent snapshot, its OAuth with pairing codes, the
 * app's upload API and a public endpoint, pure TypeScript so the Worker, tests and benchmarks run the same code. The demo
 * student is a separate entry (`@studium-autopilot/connector/demo`), so production never bundles it. Spec: docs/connector.md.
 */
export { createConnector, type Connector } from "./connector";
export type { PageError, PageView, RenderPage, ServerDeps } from "./deps";
export { MAX_REQUEST_BYTES, type HttpRequest, type HttpResponse } from "./http";
export { MAX_SNAPSHOT_BYTES } from "./client/contract";
/** The text pack's caps and the first range a store reads of it (docs/connector.md › Document text). */
export { MAX_TEXT_PACK_BYTES, TEXT_HEADER_BYTES } from "./text/textBlob";
export { TEXT_HEAD_BYTES, type StoredText } from "./text/readTextPack";
/** The caps the Worker's hourly check judges D1's state by (`apps/connector/src/alertCheck.ts`). */
export { FULL_BYTES, LINKS_PER_DAY, MAX_LINKS, OPEN_LINKS_PER_DAY } from "./app/capacity";
export type { Alert } from "./deps";
export { createMcpHandler, type LogEntry, type McpDeps } from "./mcp/server";
export { PERSONAL } from "./tools/registry";
export { METADATA_MAX_BYTES, METADATA_TIMEOUT_MS, type MetadataFetch, type MetadataFetcher } from "./oauth/clients";
export type {
  Access,
  ApprovalAnswer,
  ApprovalRecord,
  ApprovalStore,
  AuthorizationCodeRecord,
  Authenticator,
  ClientInfo,
  ClientKind,
  ConnectorStore,
  DeckEntry,
  DeckRecord,
  GrantRecord,
  GrantTokens,
  HourlyCounts,
  InboxState,
  InboxStore,
  LinkRecord,
  PairingRecord,
  PassedBody,
  PlanInboxState,
  PlanInboxStore,
  PlanRecord,
  PlanStoreEntry,
  RegisteredClient,
  SnapshotLoad,
  SnapshotRecord,
  SweepCounts,
  SweepCutoffs,
  TextLoad,
  TextStore,
  TokenSlot,
  WaitingDeck,
  WriteLimits,
} from "./store";
/** The files an assistant asks for (docs/connector.md › Files): the store the Worker implements and how it waits and wakes. */
export { type DayRule, type FileDevice, type FileKind, type FileRequestEntry, type FileRequestRecord, type FileState, type FileStore, type FileUnavailable } from "./file/fileStore";
export type { FilePusher, FileWake, FileWaking, PushResult } from "./file/fileAccess";
export type { PushTarget } from "./file/pushTarget";
export { MAX_SEALED_FILE_BYTES } from "./file/fileBlob";
export { MAX_STORED, UPLOADS_PER_DAY } from "./file/fileRules";
export { createMensaSource, type MensaPlan, type MensaSource } from "./mensa";
export { centralFromFetch, centralFromFiles, type CentralSource } from "./open/central";
export type { ConnectorCrypto, Platform } from "./crypto";
export { webPlatform, type WebGlobals } from "./webPlatform";
export { openSnapshot, sealSnapshot, type SnapshotOpen } from "./snapshotBlob";
export { appAttester, verifyAttestation, type AppAttestConfig, type AttestationCheck, type AttestRefusal } from "./attest/appAttest";
export { isProofKind, UNREADABLE, type Attester, type AttesterCheck } from "./attest/attester";
export { DEFAULT_PARTS, openAttester, openSwitch } from "./attest/open";
export { OPEN_KIND, WORK_LIMITS, WORK_TRIES, type WorkHashing, type WorkTerms } from "./attest/work";
export { appleAppAttest } from "./attest/appleRoot";
export { androidKeyAttester, googleAndroidKey, type AndroidKeyConfig, type KeyAttestRefusal } from "./attest/androidKey";
export { rootsDiffer } from "./attest/googleRoots";
export { compactStatus, revokedSet, STATUS_ALERT_MS, STATUS_OFF_MS, statusUsable, type Status, type StatusSource } from "./attest/revocation";
