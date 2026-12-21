/**
 * The invented inputs every golden fixture is made from: S, the places, fixed IVs (one per format, so no two goldens share
 * one) and a fixed gzip. A platform scripted with these seals the same bytes on every device kind.
 */
import { deriveSpaceKeys, type SpaceKeys } from "../keys";
import type { FileRef } from "../parts";
import type { RelayPlatform } from "../platform";
import { counting, scriptedRandom, storedGzip, withGzip } from "./platforms";

export const SPACE_KEY = counting(0x10, 32);
export const FILE: FileRef = { space: "space-1", device: "d0abc123def45", name: "state.json" };
export const MONTH: FileRef = { ...FILE, name: "learning-2026-11.jsonl" };
export const SLOT = { space: FILE.space, slot: "slot-1" };
export const TEXT = '{"v":1,"rows":[["todo","t1",{"title":"Übungsblatt 3"}]]}';

export const IV = {
  file: counting(0xa0, 12),
  name: counting(0xb0, 12),
  label: counting(0xc0, 12),
  join: counting(0xd0, 12),
};

/** `platform` drawing `ivs` in order and gzipping in stored blocks: what the goldens are sealed with. */
export const golden = (platform: RelayPlatform, ...ivs: Uint8Array[]): RelayPlatform =>
  withGzip(scriptedRandom(platform, ...ivs), storedGzip);

export async function keysOf(platform: RelayPlatform, spaceKey = SPACE_KEY): Promise<SpaceKeys> {
  const derived = await deriveSpaceKeys(platform, spaceKey);
  if (derived.kind !== "ok") throw new Error("a 32-byte S derives");
  return derived.keys;
}
