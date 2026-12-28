/**
 * The packs' objects in R2 (docs/connector.md): `text/<link id>` and `cards/<link id>`, written as the app's body streams in, read
 * in ranges. The first read takes the head (header and directory); every later one of the same call asks for that same version
 * (`onlyIf: etagMatches`), so a pack replaced meanwhile reads as none, never as a mix of two packs. The rows that decide live in
 * D1 (`d1Packs.ts`).
 */
import { TEXT_HEAD_BYTES, type PassedBody, type StoredText } from "@studium-autopilot/connector";

/** What the store uses of an R2 object: with a body when it was read, without when a condition failed. */
export interface R2ObjectLike {
  size: number;
  etag: string;
  uploaded: Date;
  arrayBuffer?: () => Promise<ArrayBuffer>;
}

/** The part of Cloudflare's `R2Bucket` the store uses. */
export interface R2BucketLike {
  put(key: string, value: unknown): Promise<{ size: number } | null>;
  get(
    key: string,
    options?: { range?: { offset: number; length: number }; onlyIf?: { etagMatches: string } },
  ): Promise<R2ObjectLike | null>;
  delete(keys: string | string[]): Promise<void>;
  /** Keys under `prefix`, a page at a time: the sweeps look for objects no row names (`d1Files.ts`, `d1Packs.ts`). */
  list(options: {
    prefix: string;
    limit: number;
    cursor?: string;
  }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>;
}

/** workerd's stream that refuses a body longer or shorter than its length. */
type FixedLength = new (length: number) => { readable: unknown; writable: unknown };
type Pipeable = { pipeTo(target: unknown, options: { signal: AbortSignal }): Promise<void> };

/**
 * How long a pack's body may take to arrive: a client that stops sending mid-body would otherwise hold the request, and R2's put,
 * until Cloudflare ends it. 3 MB at a slow phone's upload takes seconds; this leaves room within the request's 30 s.
 */
export const TEXT_BODY_MS = 20_000;

/** R2 deletes at most this many keys in one call, and lists at most this many in one page. */
const BATCH = 1_000;

/** Deletes `keys` (none there is fine); false when R2 failed, then some may remain. */
export async function removeKeys(bucket: R2BucketLike, keys: readonly string[]): Promise<boolean> {
  try {
    for (let at = 0; at < keys.length; at += BATCH) await bucket.delete(keys.slice(at, at + BATCH));
    return true;
  } catch {
    return false;
  }
}

/** A page of the keys under `prefix` from `cursor` on, and where the next starts (null: none); null when R2 failed. */
export async function listKeys(
  bucket: R2BucketLike,
  prefix: string,
  cursor: string | null,
): Promise<{ keys: string[]; cursor: string | null } | null> {
  try {
    const page = await bucket.list({ prefix, limit: BATCH, ...(cursor === null ? {} : { cursor }) });
    return {
      keys: page.objects.map((object) => object.key),
      cursor: page.truncated && page.cursor ? page.cursor : null,
    };
  } catch {
    return null;
  }
}

/** Which of a link's two packs: the first part of its object's key. */
export type PackName = "text" | "cards";
export const packKey = (name: PackName, linkId: string) => `${name}/${linkId}`;

async function bodyOf(object: R2ObjectLike | null): Promise<Uint8Array | null> {
  if (object === null || typeof object.arrayBuffer !== "function") return null;
  return new Uint8Array(await object.arrayBuffer());
}

/**
 * The body R2 is given, and the pipe that feeds it: bytes as they are, a stream through workerd's fixed-length stream where there
 * is one, piped under `TEXT_BODY_MS`; the put waits for the pipe too, so no pipe outlives it (as `relayBucket.ts`).
 */
function valueOf(body: PassedBody): { value: unknown; piped: Promise<void> } {
  const Fixed = (globalThis as { FixedLengthStream?: FixedLength }).FixedLengthStream;
  if (body.stream instanceof Uint8Array || !Fixed) return { value: body.stream, piped: Promise.resolve() };
  const { readable, writable } = new Fixed(body.length);
  const piped = (body.stream as Pipeable)
    .pipeTo(writable, { signal: AbortSignal.timeout(TEXT_BODY_MS) })
    .catch(() => undefined);
  return { value: readable, piped };
}

/**
 * Writes `body` under `key` as it streams in; false when R2 took another length than declared (the object then goes again) or
 * failed. The packs' and the files' (`d1Files.ts`) uploads alike.
 */
export async function putBody(bucket: R2BucketLike, key: string, body: PassedBody): Promise<boolean> {
  try {
    const { value, piped } = valueOf(body);
    const stored = await bucket.put(key, value);
    await piped;
    if (stored !== null && stored.size === body.length) return true;
    await bucket.delete(key);
    return false;
  } catch {
    return false;
  }
}

export function r2PackObjects(bucket: R2BucketLike, name: PackName) {
  const keyOf = (linkId: string) => packKey(name, linkId);
  return {
    put: (linkId: string, body: PassedBody): Promise<boolean> => putBody(bucket, keyOf(linkId), body),
    async get(linkId: string, bytes: number): Promise<StoredText | null> {
      const key = keyOf(linkId);
      let first: R2ObjectLike | null;
      try {
        first = await bucket.get(key, { range: { offset: 0, length: Math.max(1, Math.min(bytes, TEXT_HEAD_BYTES)) } });
      } catch {
        // A range past the end: the object is another than the row names (an upload in flight).
        return null;
      }
      const head = await bodyOf(first);
      if (first === null || head === null) return null;
      const { etag, size } = first;
      return {
        size,
        uploaded: first.uploaded.getTime(),
        head,
        async read(at, length) {
          try {
            return await bodyOf(
              await bucket.get(key, { range: { offset: at, length }, onlyIf: { etagMatches: etag } }),
            );
          } catch {
            return null;
          }
        },
      };
    },
    remove: (linkIds: readonly string[]) => removeKeys(bucket, linkIds.map(keyOf)),
  };
}
