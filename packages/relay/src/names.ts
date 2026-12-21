/**
 * File names hidden from the server. A file's key on the server is its pathId, `base64url(HMAC(K_path, "<device>/<name>"))` of
 * the MAC's first 16 bytes (128 bits, 22 characters). Beside it the server keeps the sealed name, `"<device>/<name>"` padded
 * with zeros to `NAME_BYTES` and sealed under K_name (`box.ts`) with `studium-autopilot relay name v1\n<space>\n<pathId>` as associated data, base64url. A listing opens
 * each name and recomputes its pathId: a name that doesn't open, or opens to another file's pathId, is skipped, so a server
 * can't show one file under another's name.
 */
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { openBox, sealBox, type BoxFailure } from "./box";
import { hmacSha256 } from "./hmac";
import type { SpaceKeys } from "./keys";
import {
  invalidFilePart,
  isFileName,
  isRelayId,
  MAX_ID_LENGTH,
  MAX_NAME_LENGTH,
  type FilePart,
  type FileRef,
} from "./parts";
import type { RelayPlatform } from "./platform";
import { decodeUtf8 } from "./text";
import { withoutZeroPadding } from "./zeroPadding";

const PATH_ID_BYTES = 16;
/**
 * What every sealed name's path is padded to with zeros (`zeroPadding.ts`): the longest `<device>/<name>` the parts allow,
 * 64 + 1 + 128 = 193 bytes. So every sealed name is 222 bytes, 296 base64url characters, and its length doesn't tell
 * `state.json` from a month file. 193 also leaves base64url without a partial last group (29 + 193 is a multiple of 3).
 */
export const NAME_BYTES = MAX_ID_LENGTH + 1 + MAX_NAME_LENGTH;
const PATH_ID = /^[A-Za-z0-9_-]{22}$/;

/** A well-formed pathId: 22 base64url characters that decode to exactly 16 bytes (the last one's spare bits zero). */
export const isPathId = (value: string): boolean =>
  PATH_ID.test(value) && fromBase64url(value)?.length === PATH_ID_BYTES;

export type PathIdResult = { kind: "ok"; pathId: string } | { kind: "invalid"; part: Exclude<FilePart, "space"> };

async function computePathId(platform: RelayPlatform, keys: SpaceKeys, device: string, name: string): Promise<string> {
  return base64url(
    (await hmacSha256(platform.crypto, keys.path, platform.utf8Encode(`${device}/${name}`))).subarray(0, PATH_ID_BYTES),
  );
}

export async function pathIdOf(
  platform: RelayPlatform,
  keys: SpaceKeys,
  device: string,
  name: string,
): Promise<PathIdResult> {
  if (!isRelayId(device)) return { kind: "invalid", part: "device" };
  if (!isFileName(name)) return { kind: "invalid", part: "name" };
  return { kind: "ok", pathId: await computePathId(platform, keys, device, name) };
}

const nameAad = (platform: RelayPlatform, space: string, pathId: string) =>
  platform.utf8Encode(`studium-autopilot relay name v1\n${space}\n${pathId}`);

export type NameSeal = { kind: "sealed"; pathId: string; sealedName: string } | { kind: "invalid"; part: FilePart };

export async function sealName(platform: RelayPlatform, keys: SpaceKeys, ref: FileRef): Promise<NameSeal> {
  const part = invalidFilePart(ref);
  if (part) return { kind: "invalid", part };
  const pathId = await computePathId(platform, keys, ref.device, ref.name);
  const path = platform.utf8Encode(`${ref.device}/${ref.name}`);
  // The parts' own limits keep every path within NAME_BYTES; this refuses rather than cuts should they ever grow apart.
  if (path.length > NAME_BYTES) return { kind: "invalid", part: "name" };
  const padded = new Uint8Array(NAME_BYTES);
  padded.set(path);
  const sealed = await sealBox(platform, keys.name, padded, nameAad(platform, ref.space, pathId));
  return { kind: "sealed", pathId, sealedName: base64url(sealed) };
}

/**
 * Why a listed name was skipped: `invalid-part` a malformed space or pathId, `format` bytes or a name no sealing makes, `version`
 * and `auth` as in `box.ts`, `mismatch` a name that opens but belongs to another pathId.
 */
export type NameFailure = BoxFailure | "invalid-part" | "mismatch";
export type NameOpen = { kind: "ok"; device: string; name: string } | { kind: "failed"; reason: NameFailure };

const failed = (reason: NameFailure): NameOpen => ({ kind: "failed", reason });

export async function openName(
  platform: RelayPlatform,
  keys: SpaceKeys,
  space: string,
  pathId: string,
  sealedName: string,
): Promise<NameOpen> {
  if (!isRelayId(space) || !isPathId(pathId)) return failed("invalid-part");
  const bytes = fromBase64url(sealedName);
  if (bytes === null) return failed("format");
  const opened = await openBox(platform, keys.name, bytes, nameAad(platform, space, pathId));
  if (opened.kind === "failed") return failed(opened.reason);
  const unpadded = withoutZeroPadding(opened.plain, NAME_BYTES);
  const path = unpadded && decodeUtf8(platform, unpadded);
  if (path === null) return failed("format");
  const slash = path.indexOf("/");
  const device = path.slice(0, slash);
  const name = path.slice(slash + 1);
  if (slash < 0 || !isRelayId(device) || !isFileName(name)) return failed("format");
  return (await computePathId(platform, keys, device, name)) === pathId
    ? { kind: "ok", device, name }
    : failed("mismatch");
}
