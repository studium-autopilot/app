/**
 * The space key S and what is derived from it. S is 32 random bytes made by the device that starts a space; it never leaves the
 * student's devices unencrypted. Each purpose has its own key, HKDF-SHA256(S, salt `studium-autopilot relay v1`, info the
 * purpose's name), so a sealed file, name or label can't be opened as another kind even where the layouts match.
 */
import { hkdfSha256 } from "./hmac";
import type { RelayPlatform } from "./platform";

export const SPACE_KEY_BYTES = 32;
const RELAY_SALT = "studium-autopilot relay v1";

export interface SpaceKeys {
  /** Seals the sync files (`envelope.ts`). */
  file: Uint8Array;
  /** Seals a file's `<device>/<name>` beside its pathId (`names.ts`). */
  name: Uint8Array;
  /** The HMAC key of the pathId, the server's key for a file (`names.ts`). */
  path: Uint8Array;
  /** Seals the device labels (`labels.ts`). */
  label: Uint8Array;
}

export const newSpaceKey = (platform: RelayPlatform): Uint8Array => platform.crypto.randomBytes(SPACE_KEY_BYTES);

/** A key of `RELAY_SALT` for `info`: the space's keys from S, the join keys from a code. */
export const relayKey = (platform: RelayPlatform, secret: Uint8Array, info: string): Promise<Uint8Array> =>
  hkdfSha256(platform.crypto, secret, platform.utf8Encode(RELAY_SALT), platform.utf8Encode(info), SPACE_KEY_BYTES);

export type SpaceKeysResult = { kind: "ok"; keys: SpaceKeys } | { kind: "invalid"; reason: "length" };

export async function deriveSpaceKeys(platform: RelayPlatform, spaceKey: Uint8Array): Promise<SpaceKeysResult> {
  if (spaceKey.length !== SPACE_KEY_BYTES) return { kind: "invalid", reason: "length" };
  const [file, name, path, label] = await Promise.all(
    ["file", "name", "path", "label"].map((info) => relayKey(platform, spaceKey, info)),
  );
  return {
    kind: "ok",
    keys: { file: file as Uint8Array, name: name as Uint8Array, path: path as Uint8Array, label: label as Uint8Array },
  };
}
