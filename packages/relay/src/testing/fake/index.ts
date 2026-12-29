/**
 * Test support (`@studium-autopilot/relay/testing`), imported only by tests: the relay's HTTP-level fake, a device's calls in a
 * few lines, the contract the fake and the Worker both pass, and platforms the self-check refuses.
 */
export {
  FAKE_INVITE,
  FAKE_ORIGIN,
  FAKE_START,
  TEST_OPEN,
  fakeRelay,
  isolateOver,
  relayRequestOf,
  responseOf,
  type FakeRelay,
} from "./fakeRelay";
export { fakeLive, type FakeLive, type FakeLiveEnd } from "./fakeLive";
export { memoryBucket, type MemoryBucket } from "./memoryBucket";
export { fakeAppAttestGate, fakeAttest } from "./attest";
export { RELAY_MIGRATIONS, sqlDb } from "./sqlDb";
export * from "./client";
export { relayContract, type ContractTarget } from "./contract";
export * from "../suites";
export { aadDropped, BROKEN_PLATFORMS, cutToLength, tagSwapped, zerosAppended } from "../brokenPlatforms";
export { FILE, IV, MONTH, SLOT, SPACE_KEY, TEXT, golden, keysOf } from "../fixtures";
export { counting, fromHex, hex, webRelayPlatform } from "../platforms";
export { GCM_CASE_16, RFC4231, RFC5869 } from "../vectors";
export { hkdfSha256, hmacSha256 } from "../../hmac";
export { joinLookup } from "../../join";
export type { JoinCode } from "../../joinCode";
