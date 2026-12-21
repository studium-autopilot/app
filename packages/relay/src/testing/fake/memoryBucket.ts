/**
 * Test support: the relay's bucket in memory, keeping R2's rules the server relies on. A put stores only a body of exactly its
 * length that ended by its deadline (as R2 behind workerd's `FixedLengthStream` and `AbortSignal.timeout`), and replaces an
 * object whole or not at all. Objects carry the version their upload claimed and when they were taken, on the injected clock.
 */
import type { Clock } from "@studium-autopilot/core";
import { readExactly, type ListedObject, type RelayBucket, type StoredBody } from "../../server";

export interface MemoryObject {
  bytes: Uint8Array;
  version: number;
  uploaded: number;
}

export type MemoryBucket = RelayBucket & { objects: Map<string, MemoryObject> };

export function memoryBucket(clock: Clock): MemoryBucket {
  const objects = new Map<string, MemoryObject>();
  return {
    objects,
    // The deadline as workerd's abort keeps it, on the fake's clock: a body that ends after it is never stored.
    async put(key, body, length, version, until) {
      const bytes = await readExactly(body, length, until - clock.now());
      if (bytes === null || clock.now() > until) return false;
      objects.set(key, { bytes, version, uploaded: clock.now() });
      return true;
    },
    async get(key): Promise<StoredBody | null> {
      const object = objects.get(key);
      return object ? { body: object.bytes, size: object.bytes.length, version: object.version } : null;
    },
    async delete(keys) {
      for (const key of keys) objects.delete(key);
    },
    // As R2's, the cursor goes on after the last key listed, so deleting listed keys skips none.
    async list({ cursor, limit }) {
      const keys = [...objects.keys()].sort().filter((key) => cursor === null || key > cursor);
      const page = keys.slice(0, limit);
      const listed: ListedObject[] = page.map((key) => ({
        key,
        uploaded: (objects.get(key) as MemoryObject).uploaded,
      }));
      return { objects: listed, cursor: keys.length > limit ? (page.at(-1) as string) : null };
    },
  };
}
