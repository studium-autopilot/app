/**
 * A Lernplan change at rest: `AES-256-GCM(K, gzip(JSON))` under the link's key K, as a deck is (`inbox/deckBlob.ts`), with
 * `studium-autopilot plan v1\n<link id>\n<entry id>` as associated data, so a change can't be moved to another link or entry, and
 * no deck, deck title or snapshot opens as a change, nor a change as one of them. Layout: version byte, 12-byte IV, ciphertext with
 * tag. The server seals with K unwrapped from the sending grant's token; the app opens with its own K. A Lernplan change takes at
 * most `MAX_SEALED_PLAN_BYTES` sealed: every row of a module at the row cap, with the app's own ids, seals to about 1,220 bytes
 * (200 unrelated random sub-chapter ids would take about 1,650, but one module's 200 rows never are: its sub-chapters share their
 * chapters' ids). One with cards takes at most `MAX_SEALED_CHANGE_BYTES`.
 */
import { MAX_SEALED_CHANGE_BYTES } from "../client/contract";
import {
  BLOB_OVERHEAD,
  openGzipBlob,
  packJson,
  sealGzipBlob,
  type OpenPlatform,
  type SealPlatform,
} from "../snapshotBlob";
import { readPlanChange, type PlanChange } from "./planChange";

export const PLAN_BLOB_VERSION = 1;
/** Version byte, IV and tag: what sealing adds to the gzipped JSON. */
export const PLAN_OVERHEAD = BLOB_OVERHEAD;
/** Far above what 200 ids or 32,000 bytes of card text become as JSON; a blob that inflates past it is not a change. */
const MAX_PLAIN_BYTES = 256 * 1024;

const associatedData = (platform: Pick<SealPlatform, "utf8Encode">, linkId: string, entryId: string) =>
  platform.utf8Encode(`studium-autopilot plan v${PLAN_BLOB_VERSION}\n${linkId}\n${entryId}`);

/** The change's JSON and its gzip: the JSON tells two changes apart, the gzip's length what sealing it will take. */
export const packPlanChange = (platform: Pick<SealPlatform, "gzip" | "utf8Encode">, change: PlanChange) =>
  packJson(platform, change);

export const sealPackedChange = (
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  entryId: string,
  packed: Uint8Array,
) => sealGzipBlob(platform, key, PLAN_BLOB_VERSION, packed, associatedData(platform, linkId, entryId));

/** For the app's web stand-in and tests: the server seals with `packPlanChange` and `sealPackedChange`. */
export async function sealPlanChange(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  entryId: string,
  change: PlanChange,
): Promise<Uint8Array> {
  return sealPackedChange(platform, key, linkId, entryId, (await packPlanChange(platform, change)).packed);
}

export type PlanChangeOpen =
  | { kind: "ok"; change: PlanChange; json: string }
  | { kind: "undecryptable" }
  | { kind: "too-large" }
  | { kind: "invalid" };

/** `json`: the change as `packPlanChange` serialises it, so the server compares a resend with what waits. */
export async function openPlanChange(
  platform: OpenPlatform,
  key: Uint8Array,
  linkId: string,
  entryId: string,
  blob: Uint8Array,
): Promise<PlanChangeOpen> {
  const opened = await openGzipBlob(platform, key, blob, () => associatedData(platform, linkId, entryId), {
    version: PLAN_BLOB_VERSION,
    maxBlobBytes: MAX_SEALED_CHANGE_BYTES,
    maxPlainBytes: MAX_PLAIN_BYTES,
  });
  if (opened.kind !== "ok") return opened;
  const change = readPlanChange(opened.json);
  return change === null ? { kind: "invalid" } : { kind: "ok", change, json: JSON.stringify(change) };
}
