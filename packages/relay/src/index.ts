/**
 * The sync relay's shared part: the keys from S, the sealed file, name and label formats, the pathId and the join code. Every
 * device kind and the server compute these byte for byte alike, so each format is pinned by a golden test beside it and run on
 * both platforms in `apps/mobile/src/native/relayAgreement.test.ts`; a change to any of them is a new version byte, never an edit. And a device's steps for
 * its space (`client/`), which every device kind calls with its own HTTP and keeps S and T in its own secret store.
 */
export type { RelayPlatform } from "./platform";
export { deriveSpaceKeys, newSpaceKey, SPACE_KEY_BYTES, type SpaceKeys } from "./keys";
export { isRelayId, type FileRef } from "./parts";
export { MAX_TEXT_BYTES, openFile, sealFile } from "./envelope";
export { openName, pathIdOf, sealName } from "./names";
export { LABEL_BYTES, openLabel, sealLabel } from "./labels";
export { newJoinCode, readJoinCode } from "./joinCode";
export { openJoin, sealJoin } from "./join";
export { spaceClientData } from "./creation";
export { NAME_HEADER, SYNC_PREFIX } from "./protocol";
export {
  LIVE_PING,
  LIVE_PONG,
  LIVE_REMOVED,
  LIVE_REPLACED,
  LIVE_ROUTE,
  liveMessageOf,
  type LiveMessage,
  type LiveWord,
} from "./live";
// Whether the device's own crypto seals and opens every format as every other device kind does, before the relay uses it.
export { checkPlatform } from "./selfCheck";
// A device's steps to start, join, list and leave a space, over HTTP the device brings (`client/`): the same on every device kind.
export {
  authorizationOf,
  type ClientAnswer,
  type ClientDeps,
  type RelayCredential,
  type SetupFailed,
  type SetupFailure,
  type SpaceSecret,
} from "./client/http";
// One reading of the server's refusals for the sync and the setup steps alike.
export { deviceGone, fileMissing, holds, MAX_PAUSE_MS, refusalOf, type Refusal } from "./client/answers";
export { appAttestCreation, createSpace, noCreation, type CreationGate, type CreationProof } from "./client/create";
export { openCreation } from "./client/open";
export { androidKeyCreation, type KeyAttestation } from "./client/androidKey";
export { claimJoin, issueJoin, sendLabel } from "./client/pairing";
export { deleteSpace, listMembers, removeMember, type Member } from "./client/members";
