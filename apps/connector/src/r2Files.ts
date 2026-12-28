/**
 * The files' copies in R2 (docs/connector.md › Files): `file/<request id>/<mark>`, named by the claim that made each. A request
 * asked again after its hour, or claimed again after an upload died, gets an object of its own, so whatever deletes one copy can
 * never take another's. The rows that decide live in D1 (`d1Files.ts`).
 */
import type { R2BucketLike } from "./r2Packs";

const PREFIX = "file/";
/** R2 deletes at most this many keys in one call, and lists at most this many in one page. */
const BATCH = 1_000;

export const fileKey = (id: string, mark: string) => `${PREFIX}${id}/${mark}`;

/** SQL naming a row's copy as `fileKey` does, to compare with keys R2 listed or a read found. */
export const FILE_KEY_SQL = `'${PREFIX}' || id || '/' || mark`;

/** Deletes `keys`; false when R2 failed, then some may remain. */
export async function removeCopies(bucket: R2BucketLike, keys: readonly string[]): Promise<boolean> {
  try {
    for (let at = 0; at < keys.length; at += BATCH) await bucket.delete(keys.slice(at, at + BATCH));
    return true;
  } catch {
    return false;
  }
}

/** A page of the copies' keys from `cursor` on, and where the next starts (null: none); null when R2 failed. */
export async function listCopies(
  bucket: R2BucketLike,
  cursor: string | null,
): Promise<{ keys: string[]; cursor: string | null } | null> {
  try {
    const page = await bucket.list({ prefix: PREFIX, limit: BATCH, ...(cursor === null ? {} : { cursor }) });
    return {
      keys: page.objects.map((object) => object.key),
      cursor: page.truncated && page.cursor ? page.cursor : null,
    };
  } catch {
    return null;
  }
}
