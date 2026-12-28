/**
 * The files' copies in R2 (docs/connector.md › Files): `file/<request id>/<mark>`, named by the claim that made each. A request
 * asked again after its hour, or claimed again after an upload died, gets an object of its own, so whatever deletes one copy can
 * never take another's. The rows that decide live in D1 (`d1Files.ts`).
 */
import { listKeys, type R2BucketLike } from "./r2Packs";

const PREFIX = "file/";

export const fileKey = (id: string, mark: string) => `${PREFIX}${id}/${mark}`;

/** SQL naming a row's copy as `fileKey` does, to compare with keys R2 listed or a read found. */
export const FILE_KEY_SQL = `'${PREFIX}' || id || '/' || mark`;

/** A page of the copies' keys from `cursor` on (`listKeys`). */
export const listCopies = (bucket: R2BucketLike, cursor: string | null) => listKeys(bucket, PREFIX, cursor);
