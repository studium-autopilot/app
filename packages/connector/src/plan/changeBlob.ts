/**
 * A Lernplan change at rest: `AES-256-GCM(K, gzip(JSON))` under the link's key K, as a deck is (`inbox/deckBlob.ts`), with
 * `studium-autopilot plan v1\n<link id>\n<entry id>` as associated data, so a change can't be moved to another link or entry, and
 * no deck, deck title or snapshot opens as a change, nor a change as one of them. Layout: version byte, 12-byte IV, ciphertext with
 * tag. The server seals with K unwrapped from the sending grant's token; the app opens with its own K. At most
 * `MAX_SEALED_PLAN_BYTES` sealed: every row of a module at the row cap, with the app's own ids, seals to about 1,220 bytes (200
 * unrelated random sub-chapter ids would take about 1,650, but one module's 200 rows never are: its sub-chapters share their
 * chapters' ids).
 */
import { MAX_SEALED_PLAN_BYTES } from "../client/contract";
import type { OpenPlatform } from "../inbox/deckBlob";
import type { SealPlatform } from "../snapshotBlob";
import { readPlanChange, type PlanChange } from "./planChange";

export const PLAN_BLOB_VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Version byte, IV and tag: what sealing adds to the gzipped JSON. */
export const PLAN_OVERHEAD = 1 + IV_BYTES + TAG_BYTES;
/** Far above what 200 ids become as JSON; a blob that inflates past it is not a change. */
const MAX_PLAIN_BYTES = 64 * 1024;

const associatedData = (platform: Pick<SealPlatform, "utf8Encode">, linkId: string, entryId: string) =>
  platform.utf8Encode(`studium-autopilot plan v${PLAN_BLOB_VERSION}\n${linkId}\n${entryId}`);

/** The change's JSON and its gzip: the JSON tells two changes apart, the gzip's length what sealing it will take. */
export async function packPlanChange(platform: Pick<SealPlatform, "gzip" | "utf8Encode">, change: PlanChange): Promise<{ json: string; packed: Uint8Array }> {
  const json = JSON.stringify(change);
  return { json, packed: await platform.gzip(platform.utf8Encode(json)) };
}

export async function sealPackedChange(platform: SealPlatform, key: Uint8Array, linkId: string, entryId: string, packed: Uint8Array): Promise<Uint8Array> {
  const iv = platform.crypto.randomBytes(IV_BYTES);
  const sealed = await platform.crypto.aesGcmEncrypt(key, iv, packed, associatedData(platform, linkId, entryId));
  const blob = new Uint8Array(1 + IV_BYTES + sealed.length);
  blob[0] = PLAN_BLOB_VERSION;
  blob.set(iv, 1);
  blob.set(sealed, 1 + IV_BYTES);
  return blob;
}

/** For the app's web stand-in and tests: the server seals with `packPlanChange` and `sealPackedChange`. */
export async function sealPlanChange(platform: SealPlatform, key: Uint8Array, linkId: string, entryId: string, change: PlanChange): Promise<Uint8Array> {
  return sealPackedChange(platform, key, linkId, entryId, (await packPlanChange(platform, change)).packed);
}

export type PlanChangeOpen = { kind: "ok"; change: PlanChange; json: string } | { kind: "undecryptable" } | { kind: "too-large" } | { kind: "invalid" };

/** `json`: the change as `packPlanChange` serialises it, so the server compares a resend with what waits. */
export async function openPlanChange(platform: OpenPlatform, key: Uint8Array, linkId: string, entryId: string, blob: Uint8Array): Promise<PlanChangeOpen> {
  if (blob.length <= PLAN_OVERHEAD || blob.length > MAX_SEALED_PLAN_BYTES || blob[0] !== PLAN_BLOB_VERSION) return { kind: "undecryptable" };
  const plain = await platform.crypto.aesGcmDecrypt(key, blob.subarray(1, 1 + IV_BYTES), blob.subarray(1 + IV_BYTES), associatedData(platform, linkId, entryId));
  if (plain === null) return { kind: "undecryptable" };
  let json: unknown;
  try {
    const packed = await platform.gunzip(plain, MAX_PLAIN_BYTES);
    if (packed === null) return { kind: "too-large" };
    json = JSON.parse(platform.utf8Decode(packed));
  } catch {
    return { kind: "invalid" };
  }
  const change = readPlanChange(json);
  return change === null ? { kind: "invalid" } : { kind: "ok", change, json: JSON.stringify(change) };
}
