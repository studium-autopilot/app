/**
 * Reading a space. The listing carries every confirmed file (its pathId, sealed name, version and size) and every member (slot,
 * sealed label, last-seen day) with `ETag: "<list_seq>"`; asked with that ETag in `If-None-Match` while nothing changed, it is a
 * 304 that read two rows (the device and its space). A space of class `open` says so (`open: true`): its limits hold until an
 * attested device joins. A file's body comes from R2 with its own version as the ETag: the version
 * the upload that wrote those bytes claimed.
 */
import { isPathId } from "../names";
import { authenticate } from "./auth";
import type { RelayDeps } from "./deps";
import { empty, etagOf, json, matches, refusal, type RelayRequest, type RelayResponse } from "./http";
import { objectKey, rowsOf, type StoredBody } from "./storage";

const CONFIRMED = "SELECT version FROM relay_file WHERE space = ?1 AND path = ?2 AND version IS NOT NULL";

type FileRow = { path: string; name: string; version: number; size: number };
type DeviceRow = { slot: string; label: string | null; seen_day: string };

export async function listRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  const auth = await authenticate(deps, request, { listSeq: true });
  if (auth.kind === "refused") return auth.response;
  const { space, listSeq } = auth.device;
  if (matches(request, listSeq)) return empty(304, { etag: etagOf(listSeq) });
  // One batch, so the ETag is the list_seq of exactly these rows.
  const [seq, files, devices] = await deps.db.batch([
    deps.db.prepare("SELECT list_seq, class FROM relay_space WHERE id = ?1").bind(space),
    deps.db
      .prepare("SELECT path, name, version, size FROM relay_file WHERE space = ?1 AND version IS NOT NULL")
      .bind(space),
    deps.db.prepare("SELECT slot, label, seen_day FROM relay_device WHERE space = ?1").bind(space),
  ]);
  const row = seq?.results?.[0] as { list_seq?: number; class?: string } | undefined;
  const current = row?.list_seq;
  if (current === undefined) return refusal(401, "removed");
  return json(
    200,
    {
      list_seq: current,
      ...(row?.class === "open" ? { open: true } : {}),
      files: ((files?.results ?? []) as FileRow[]).map((row) => ({
        id: row.path,
        name: row.name,
        version: row.version,
        size: row.size,
      })),
      devices: ((devices?.results ?? []) as DeviceRow[]).map((row) => ({
        slot: row.slot,
        label: row.label,
        seen: row.seen_day,
      })),
    },
    { etag: etagOf(current) },
  );
}

export async function getRoute(deps: RelayDeps, request: RelayRequest, pathId: string): Promise<RelayResponse> {
  const auth = await authenticate(deps, request);
  if (auth.kind === "refused") return auth.response;
  if (!isPathId(pathId)) return refusal(404, "no_file");
  const { space } = auth.device;
  // Only a confirmed version is served: a claim's object may already be in R2 before its confirm. A confirm between the row's read
  // and R2's deletes the version read: the row is read once more, for the version that replaced it.
  let stored: StoredBody | null = null;
  for (let tries = 0; tries < 2 && stored === null; tries++) {
    const [row] = await rowsOf<{ version: number }>(deps.db.prepare(CONFIRMED).bind(space, pathId));
    if (!row) return refusal(404, "no_file");
    stored = await deps.bucket.get(objectKey(space, pathId, row.version));
  }
  if (stored === null || stored.version === null) return refusal(404, "no_file");
  return {
    status: 200,
    headers: { "content-type": "application/octet-stream", "cache-control": "no-store", etag: etagOf(stored.version) },
    body: { stream: stored.body, length: stored.size },
  };
}
