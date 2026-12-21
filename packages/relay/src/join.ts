/**
 * Pairing a device by its join code C (`joinCode.ts`). Two keys come from C as its 20 ASCII characters, by `relayKey` (HKDF
 * with the relay's salt, `keys.ts`) with info `"join lookup"` and `"join wrap"`. The lookup is all the server learns of C: the store's key for the join,
 * base64url. Under the wrap key a member seals what the new device needs, `{space, key: S, slot, label}` as JSON (its own slot
 * and sealed label, so the new device can say whom it joined), with `studium-autopilot relay join v1\n<lookup>` as associated
 * data (`box.ts`), base64url. The new device opens it with the C it was told.
 */
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { BOX_OVERHEAD, openBox, sealBox, type BoxFailure } from "./box";
import type { JoinCode } from "./joinCode";
import { relayKey, SPACE_KEY_BYTES } from "./keys";
import { LABEL_BYTES } from "./labels";
import { isRelayId } from "./parts";
import type { RelayPlatform } from "./platform";
import { decodeUtf8 } from "./text";

/** What a member hands a new device: the space, S, and its own slot and sealed label (`labels.ts`). */
export interface JoinPayload {
  space: string;
  spaceKey: Uint8Array;
  slot: string;
  sealedLabel: string;
}

const joinKey = (platform: RelayPlatform, code: JoinCode, info: "join lookup" | "join wrap") =>
  relayKey(platform, platform.utf8Encode(code), info);

/** The server's key for the join waiting under `code`. */
export const joinLookup = async (platform: RelayPlatform, code: JoinCode): Promise<string> =>
  base64url(await joinKey(platform, code, "join lookup"));

const joinAad = (platform: RelayPlatform, lookup: string) =>
  platform.utf8Encode(`studium-autopilot relay join v1\n${lookup}`);

const isSealedLabel = (value: unknown): value is string =>
  typeof value === "string" && fromBase64url(value)?.length === BOX_OVERHEAD + LABEL_BYTES;

export type JoinSeal = { kind: "sealed"; lookup: string; blob: string } | { kind: "invalid"; part: keyof JoinPayload };

export async function sealJoin(platform: RelayPlatform, code: JoinCode, payload: JoinPayload): Promise<JoinSeal> {
  if (!isRelayId(payload.space)) return { kind: "invalid", part: "space" };
  if (payload.spaceKey.length !== SPACE_KEY_BYTES) return { kind: "invalid", part: "spaceKey" };
  if (!isRelayId(payload.slot)) return { kind: "invalid", part: "slot" };
  if (!isSealedLabel(payload.sealedLabel)) return { kind: "invalid", part: "sealedLabel" };
  const lookup = await joinLookup(platform, code);
  const json = JSON.stringify({
    space: payload.space,
    key: base64url(payload.spaceKey),
    slot: payload.slot,
    label: payload.sealedLabel,
  });
  const blob = await sealBox(
    platform,
    await joinKey(platform, code, "join wrap"),
    platform.utf8Encode(json),
    joinAad(platform, lookup),
  );
  return { kind: "sealed", lookup, blob: base64url(blob) };
}

/** `payload`: it opened, but isn't what `sealJoin` seals. `format`, `version`, `auth` as in `box.ts` (`auth`: another code). */
export type JoinFailure = BoxFailure | "payload";
export type JoinOpen = { kind: "ok"; payload: JoinPayload } | { kind: "failed"; reason: JoinFailure };

/** The four known members, each checked; members a later version adds are ignored, so an older app still joins. */
function payloadOf(json: unknown): JoinPayload | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const { space, key, slot, label } = json as Record<string, unknown>;
  if (typeof space !== "string" || !isRelayId(space) || typeof slot !== "string" || !isRelayId(slot)) return null;
  const spaceKey = typeof key === "string" ? fromBase64url(key) : null;
  return spaceKey?.length === SPACE_KEY_BYTES && isSealedLabel(label)
    ? { space, spaceKey, slot, sealedLabel: label }
    : null;
}

export async function openJoin(platform: RelayPlatform, code: JoinCode, blob: string): Promise<JoinOpen> {
  const bytes = fromBase64url(blob);
  if (bytes === null) return { kind: "failed", reason: "format" };
  const lookup = await joinLookup(platform, code);
  const opened = await openBox(platform, await joinKey(platform, code, "join wrap"), bytes, joinAad(platform, lookup));
  if (opened.kind === "failed") return opened;
  const json = decodeUtf8(platform, opened.plain);
  let payload: JoinPayload | null = null;
  try {
    if (json !== null) payload = payloadOf(JSON.parse(json));
  } catch {
    // Not JSON: no payload.
  }
  return payload ? { kind: "ok", payload } : { kind: "failed", reason: "payload" };
}
