/**
 * The sync relay's shared part: the keys from S, the sealed file, name and label formats, the pathId and the join code. Every
 * device kind and the server compute these byte for byte alike, so each format is pinned by a golden test beside it and run on
 * both platforms in `agreement.test.ts`; a change to any of them is a new version byte, never an edit. And a device's steps for
 * its space (`client/`), which every device kind calls with its own HTTP and keeps S and T in its own secret store.
 */
export type { RelayCrypto, RelayPlatform } from "./platform";
export { deriveSpaceKeys, newSpaceKey, SPACE_KEY_BYTES, type SpaceKeys, type SpaceKeysResult } from "./keys";
export type { BoxFailure } from "./box";
export { isFileName, isRelayId, type FilePart, type FileRef } from "./parts";
export { isSealedFileLength, MAX_TEXT_BYTES, openFile, sealFile, type FileFailure, type FileOpen, type FileSeal } from "./envelope";
export { isPathId, openName, pathIdOf, sealName, type NameFailure, type NameOpen, type NameSeal, type PathIdResult } from "./names";
export { LABEL_BYTES, openLabel, sealLabel, type LabelFailure, type LabelOpen, type LabelRef, type LabelSeal } from "./labels";
export { formatJoinCode, JOIN_CODE_LENGTH, newJoinCode, readJoinCode, type JoinCode, type JoinCodeRead } from "./joinCode";
export { joinLookup, openJoin, sealJoin, type JoinFailure, type JoinOpen, type JoinPayload, type JoinSeal } from "./join";
export { joinClientData, spaceClientData } from "./creation";
export { NAME_HEADER, SYNC_PREFIX } from "./protocol";
// Whether the device's own crypto seals and opens every format as every other device kind does, before the relay uses it.
export { checkPlatform, type SelfCheck, type SelfCheckStep } from "./selfCheck";
// A device's steps to start, join, list and leave a space, over HTTP the device brings (`client/`): the same on every device kind.
export {
  authorizationOf,
  type ClientAnswer,
  type ClientDeps,
  type ClientHttp,
  type ClientRequest,
  type RelayCredential,
  type SetupFailed,
  type SetupFailure,
  type SpaceSecret,
} from "./client/http";
// One reading of the server's refusals for the sync and the setup steps alike.
export { deviceGone, fileMissing, holds, MAX_PAUSE_MS, refusalOf, type Refusal } from "./client/answers";
export {
  appAttestCreation,
  createSpace,
  noCreation,
  type Attestation,
  type Created,
  type Creation,
  type CreationGate,
  type CreationProof,
  type CreationUnavailable,
  type NoCreation,
  type Proof,
} from "./client/create";
export { openCreation } from "./client/open";
export { ANDROID_KEY_KIND, androidKeyCreation, type KeyAttestation } from "./client/androidKey";
export { claimJoin, issueJoin, sendLabel, type Claimed, type Issued, type Sent } from "./client/pairing";
export { deleteSpace, listMembers, removeMember, type Done, type Member, type Members } from "./client/members";
