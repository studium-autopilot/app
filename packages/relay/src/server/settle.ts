/**
 * How a claim ends (design §3, steps 3 and the failure paths). Each statement is guarded by the claim's `pending_seq`, so a claim
 * the janitor, a release or a takeover took is left alone. Every version has its own object (`objectKey`), so no step can reach a
 * body another claim wrote.
 * - **Confirm**, after R2 took the body: the file row takes the version, size and sealed name; the space's `list_seq` rises and
 *   comes back for the answer, with the version it replaced, whose object the caller then deletes; the booking becomes the new size.
 * - **Release**, when the body never arrived or the janitor finds the claim abandoned: a first claim's row goes with its booking;
 *   an existing file keeps its row, its old version and the larger booking. `list_seq` rises. Only a release that took the claim
 *   deletes the claim's object: one that found it confirmed meanwhile leaves the file's body alone.
 * - After a confirm that found nothing, the claim's object is deleted unless a row holds its version.
 */
import type { RelayDeps } from "./deps";
import { bound, objectKey, rowsOf, type RelayValue } from "./storage";

const PENDING = "EXISTS (SELECT 1 FROM relay_file WHERE space = ?1 AND path = ?2 AND pending_seq = ?3";
const BOOKED = "(SELECT booked FROM relay_file WHERE space = ?1 AND path = ?2)";

const CONFIRM_SPACE = `UPDATE relay_space SET list_seq = list_seq + 1, bytes = bytes + ?4 - ${BOOKED} WHERE id = ?1 AND ${PENDING})
  RETURNING list_seq, devices - (SELECT count(*) FROM relay_device WHERE space = ?1 AND slot = ?6) AS others, (SELECT version FROM relay_file WHERE space = ?1 AND path = ?2) AS replaced`;
const CONFIRM_TOTALS = `UPDATE relay_totals SET bytes = bytes + ?4 - ${BOOKED} WHERE id = 1 AND ${PENDING} AND booked <> ?4)`;
const CONFIRM_FILE = `UPDATE relay_file SET version = pending_seq, size = pending_size, booked = pending_size, name = ?5,
    pending_seq = NULL, pending_size = NULL, pending_until = NULL
  WHERE space = ?1 AND path = ?2 AND pending_seq = ?3`;

/** What a confirm did: the space's new `list_seq` and the version it replaced (null for a first claim). */
export interface Confirmed {
  listSeq: number;
  replaced: number | null;
  /** The space's devices beside the one that wrote, which may have been removed meanwhile: with none, nobody is to hear of it. */
  others: number;
}

/** The space's new `list_seq` and the version replaced, or null when the claim was no longer there to confirm. */
export async function confirmClaim(
  deps: RelayDeps,
  space: string,
  path: string,
  version: number,
  size: number,
  name: string,
  slot: string,
): Promise<Confirmed | null> {
  const values: RelayValue[] = [space, path, version, size, name, slot];
  const [spaceRow] = await deps.db.batch(
    [CONFIRM_SPACE, CONFIRM_TOTALS, CONFIRM_FILE].map((sql) => bound(deps.db, sql, values)),
  );
  const row = spaceRow?.results?.[0] as { list_seq?: number; others?: number; replaced?: number | null } | undefined;
  if (row?.list_seq === undefined) return null;
  return {
    listSeq: row.list_seq,
    others: row.others ?? 0,
    replaced: typeof row.replaced === "number" ? row.replaced : null,
  };
}

/** Deletes the object of the version a confirm replaced: no row names it any more. */
export async function dropReplaced(deps: RelayDeps, space: string, path: string, replaced: number): Promise<void> {
  await deps.bucket.delete([objectKey(space, path, replaced)]);
}

const RELEASE_SPACE = `UPDATE relay_space SET list_seq = list_seq + 1,
    files = files - (SELECT version IS NULL FROM relay_file WHERE space = ?1 AND path = ?2),
    bytes = bytes - (SELECT CASE WHEN version IS NULL THEN booked ELSE 0 END FROM relay_file WHERE space = ?1 AND path = ?2)
  WHERE id = ?1 AND ${PENDING})`;
const RELEASE_TOTALS = `UPDATE relay_totals SET bytes = bytes - ${BOOKED} WHERE id = 1 AND ${PENDING} AND version IS NULL)`;
const RELEASE_FIRST = "DELETE FROM relay_file WHERE space = ?1 AND path = ?2 AND pending_seq = ?3 AND version IS NULL";
const RELEASE_KEPT =
  "UPDATE relay_file SET pending_seq = NULL, pending_size = NULL, pending_until = NULL WHERE space = ?1 AND path = ?2 AND pending_seq = ?3";
const HOLDS_VERSION = "SELECT count(*) AS n FROM relay_file WHERE space = ?1 AND path = ?2 AND version = ?3";

/** Releases the claim `version` of `path`, then deletes that claim's object if the release took it. */
export async function releaseClaim(deps: RelayDeps, space: string, path: string, version: number): Promise<void> {
  const values: RelayValue[] = [space, path, version];
  const [took] = await deps.db.batch(
    [RELEASE_SPACE, RELEASE_TOTALS, RELEASE_FIRST, RELEASE_KEPT].map((sql) => bound(deps.db, sql, values)),
  );
  if (took?.meta.changes === 1) await deps.bucket.delete([objectKey(space, path, version)]);
}

/** After a confirm that found nothing: the body R2 took for `version` is deleted unless a row holds that version. */
export async function dropIfUnowned(deps: RelayDeps, space: string, path: string, version: number): Promise<void> {
  const [row] = await rowsOf<{ n: number }>(bound(deps.db, HOLDS_VERSION, [space, path, version]));
  if (row?.n === 0) await deps.bucket.delete([objectKey(space, path, version)]);
}
