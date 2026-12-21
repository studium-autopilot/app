/**
 * The sync relay's bucket on R2 (`SYNC`, `--jurisdiction eu`; docs/relay.md): `<space>/<pathId>`, each object with the version
 * its upload claimed (`customMetadata.v`). A PUT's body goes to R2 as it arrives, through workerd's `FixedLengthStream` of the
 * claimed length (R2 needs a known length and the stream refuses a byte more or less), piped under `AbortSignal.timeout` until the
 * claim's deadline, so nothing lands after it. Where workerd's stream is missing (Node, in tests) the body is read whole under the
 * same rules first. A put that ends past the deadline counts as failed either way.
 */
import type { Clock } from "@studium-autopilot/core";
import { readExactly, type RelayBucket } from "@studium-autopilot/relay/server";

/** The part of Cloudflare's `R2Bucket` the relay uses. */
export interface R2SyncBucket {
  put(
    key: string,
    value: unknown,
    options?: { customMetadata?: Record<string, string> },
  ): Promise<{ size: number } | null>;
  get(key: string): Promise<{ size: number; body: unknown; customMetadata?: Record<string, string> } | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: {
    cursor?: string;
    limit?: number;
  }): Promise<{ objects: { key: string; uploaded: Date }[]; truncated: boolean; cursor?: string }>;
}

type FixedLength = new (length: number) => { readable: unknown; writable: unknown };
type Pipeable = { pipeTo(target: unknown, options: { signal: AbortSignal }): Promise<void> };

/** The stored size, or null when nothing was stored. `late` says whether the claim's deadline has passed. */
async function store(
  bucket: R2SyncBucket,
  key: string,
  body: unknown,
  length: number,
  withinMs: number,
  version: number,
  late: () => boolean,
): Promise<number | null> {
  const options = { customMetadata: { v: String(version) } };
  const Fixed = (globalThis as { FixedLengthStream?: FixedLength }).FixedLengthStream;
  if (!Fixed || body instanceof Uint8Array) {
    // Read whole first, so the deadline is checked before R2 is written, as the abort keeps it in workerd.
    const bytes = await readExactly(body, length, withinMs);
    return bytes === null || late() ? null : ((await bucket.put(key, bytes, options))?.size ?? null);
  }
  const { readable, writable } = new Fixed(length);
  const piped = (body as Pipeable)
    .pipeTo(writable, { signal: AbortSignal.timeout(Math.max(0, withinMs)) })
    .catch(() => undefined);
  const stored = await bucket.put(key, readable, options);
  await piped;
  return stored?.size ?? null;
}

export function r2SyncBucket(bucket: R2SyncBucket, clock: Clock): RelayBucket {
  return {
    async put(key, body, length, version, until) {
      try {
        const late = () => clock.now() > until;
        const size = await store(bucket, key, body, length, until - clock.now(), version, late);
        // A put workerd finished past the deadline counts as failed: its release deletes a first claim's object.
        return size === length && !late();
      } catch {
        return false;
      }
    },
    async get(key) {
      const object = await bucket.get(key);
      if (object === null) return null;
      const version = Number(object.customMetadata?.v);
      return {
        body: object.body,
        size: object.size,
        version: Number.isSafeInteger(version) && version > 0 ? version : null,
      };
    },
    delete: (keys) => bucket.delete([...keys]),
    async list({ cursor, limit }) {
      const page = await bucket.list({ limit, ...(cursor === null ? {} : { cursor }) });
      return {
        objects: page.objects.map((object) => ({ key: object.key, uploaded: object.uploaded.getTime() })),
        cursor: page.truncated && page.cursor ? page.cursor : null,
      };
    },
  };
}
