/**
 * A space's life: a challenge (nothing stored), the creation through a gate, and the deletion. A space is created with the id its
 * challenge names and with its first device, whose slot the server draws. It is deleted by any member, by the removal of its last
 * device, and by the janitor: its rows first, then its objects by the keys D1 held (deletes are free and need no list). Creations
 * stop at the relay's 50 a UTC day (`BUDGETS.creations`), counted exactly on the day row by the batch that creates; those of class
 * `open` instead at their own pool (`OPEN`: a day's and the number standing), counted on the day row and the totals row.
 */
import { isProofKind } from "@studium-autopilot/connector";
import { spaceClientData } from "../creation";
import { authenticate } from "./auth";
import { issueChallenge, markUsed, readChallenge, UNUSED } from "./challenge";
import { BUDGETS } from "./budgets";
import { nextUtcMidnight, secondsUntil, today, utcDay, type RelayDeps, type RequestContext } from "./deps";
import { empty, json, objectBody, refusal, type RelayRequest, type RelayResponse } from "./http";
import { isToken, newId, tokenHash } from "./ids";
import { OPEN } from "./limits";
import { ring } from "./live";
import { bound, objectKey, rowsOf, type RelayValue } from "./storage";

const DELETE_BATCH = 1_000;

export async function challengeRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  const kind = objectBody(request)?.kind;
  if (!isProofKind(kind)) return refusal(400, "invalid_request");
  const gate = deps.gates.find((one) => one.kind === kind);
  if (!gate) return refusal(403, "gate_off");
  const { challenge, expiresAt } = await issueChallenge(deps, kind);
  return json(200, { challenge, expires_at: expiresAt, ...gate.terms });
}

/** `{challenge, token, proof: {kind, …}}` → 201 `{space, slot}`; the challenge used before, also for a space since deleted → 409 `challenge_used`. */
export async function createRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  const body = objectBody(request);
  const proof = body?.proof;
  if (!body || !isToken(body.token) || typeof proof !== "object" || proof === null || Array.isArray(proof))
    return refusal(400, "invalid_request");
  const challenge = await readChallenge(deps, body.challenge);
  if (challenge === null) return refusal(403, "challenge_expired");
  const kind = (proof as Record<string, unknown>).kind;
  const gate = deps.gates.find((one) => one.kind === kind);
  if (!gate || kind !== challenge.kind) return refusal(403, "gate_off");
  const clientData = await spaceClientData(deps.platform, body.challenge as string, body.token);
  const verdict = await gate.verify({ clientData, proof: proof as Record<string, unknown> });
  if (!verdict.ok) {
    deps.log({ relay: "space_refused", gate: gate.kind, reason: verdict.reason });
    return refusal(403, "proof_refused");
  }
  const open = verdict.class === "open";
  const slot = newId(deps.platform);
  const day = today(deps);
  const hash = await tokenHash(deps.platform, challenge.space, slot, body.token);
  const utc = utcDay(deps);
  const added = `EXISTS (SELECT 1 FROM relay_device WHERE space = ?1 AND slot = ?2)`;
  // The device goes in only with the space this request made: a space always has a device, so one that stands without a device is
  // new, and one the caps refused or whose challenge was used isn't there. The day's creation, an `open` space's place in its
  // pool and the challenge's mark are written only where this request's device (its slot is new) went in.
  const [made] = await deps.db.batch([
    deps.db
      .prepare(
        `INSERT INTO relay_space (id, class, created_day, lone_day, lone_at, devices, list_seq) SELECT ?1, ?2, ?3, ?3, ?6, 1, 1
         WHERE ${UNUSED} AND CASE WHEN ?2 = 'open'
           THEN coalesce((SELECT open_creations FROM relay_day WHERE day = ?4), 0) < ?7 AND (SELECT open_spaces FROM relay_totals WHERE id = 1) < ?8
           ELSE coalesce((SELECT creations FROM relay_day WHERE day = ?4), 0) < ?5 END
         ON CONFLICT DO NOTHING`,
      )
      .bind(challenge.space, verdict.class, day, utc, BUDGETS.creations, deps.clock.now(), OPEN.perDay, OPEN.atOnce),
    deps.db
      .prepare(
        "INSERT INTO relay_device (space, slot, token_hash, seen_day) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM relay_space WHERE id = ?1) AND NOT EXISTS (SELECT 1 FROM relay_device WHERE space = ?1)",
      )
      .bind(challenge.space, slot, hash, day),
    deps.db
      .prepare(
        `INSERT INTO relay_day (day, creations, open_creations) SELECT ?3, ?4, 1 - ?4 WHERE ${added}
         ON CONFLICT (day) DO UPDATE SET creations = creations + excluded.creations, open_creations = open_creations + excluded.open_creations`,
      )
      .bind(challenge.space, slot, utc, open ? 0 : 1),
    ...(open
      ? [
          deps.db
            .prepare(`UPDATE relay_totals SET open_spaces = open_spaces + 1 WHERE id = 1 AND ${added}`)
            .bind(challenge.space, slot),
        ]
      : []),
    ...markUsed(deps, challenge, challenge.space, slot),
  ]);
  if (made?.meta.changes === 1) return json(201, { space: challenge.space, slot });
  const [used] = await rowsOf(
    deps.db
      .prepare(`SELECT 1 WHERE EXISTS (SELECT 1 FROM relay_space WHERE id = ?1) OR NOT ${UNUSED}`)
      .bind(challenge.space),
  );
  if (used) return refusal(409, "challenge_used");
  const tomorrow = { "retry-after": secondsUntil(deps, nextUtcMidnight(deps)) };
  if (!open) return refusal(503, "relay_full", { scope: "new_devices" }, tomorrow);
  const [pool] = await rowsOf<{ today: number | null; standing: number }>(
    deps.db
      .prepare(
        "SELECT (SELECT open_creations FROM relay_day WHERE day = ?1) AS today, open_spaces AS standing FROM relay_totals WHERE id = 1",
      )
      .bind(utc),
  );
  deps.alert?.("relay_open_pool_used", {
    today: pool?.today ?? 0,
    per_day: OPEN.perDay,
    standing: pool?.standing ?? 0,
    at_once: OPEN.atOnce,
  });
  return refusal(503, "open_full", { scope: "new_devices" }, tomorrow);
}

/**
 * Which space rows a deletion may take, beside the id (`?1`): an SQL condition on `relay_space` and its values from `?2` on. A
 * removal of the last device takes the space only while it has none (a join between them keeps it), the janitor only while it
 * still falls due.
 */
export interface SpaceGuard {
  sql: string;
  values: RelayValue[];
}

/**
 * Deletes `space` where `guard` still holds: every row in one batch, its bytes taken off the relay's total, then its objects by the
 * keys its rows held. The rows go first, so a join, an upgrade or an upload that got its answer before is never wiped after it; an
 * object of a claim confirmed between the read and the batch is left to the sweep, and so are those R2 didn't delete now: the space
 * is gone all the same, so its devices are told, and a second try would find no space to authorize it. True when the space went.
 */
export async function removeSpace(
  deps: RelayDeps,
  space: string,
  guard: SpaceGuard = { sql: "1", values: [] },
): Promise<boolean> {
  const files = await rowsOf<{ path: string; version: number | null; pending_seq: number | null }>(
    deps.db.prepare("SELECT path, version, pending_seq FROM relay_file WHERE space = ?1").bind(space),
  );
  const values: RelayValue[] = [space, ...guard.values];
  const standing = `EXISTS (SELECT 1 FROM relay_space WHERE id = ?1 AND (${guard.sql}))`;
  const answers = await deps.db.batch(
    [
      `UPDATE relay_totals SET bytes = bytes - (SELECT bytes FROM relay_space WHERE id = ?1),
         open_spaces = open_spaces - (SELECT class = 'open' FROM relay_space WHERE id = ?1)
       WHERE id = 1 AND ${standing}`,
      `DELETE FROM relay_file WHERE space = ?1 AND ${standing}`,
      `DELETE FROM relay_device WHERE space = ?1 AND ${standing}`,
      `DELETE FROM relay_space WHERE id = ?1 AND (${guard.sql})`,
    ].map((sql) => bound(deps.db, sql, values)),
  );
  if (answers[3]?.meta.changes !== 1) return false;
  const keys = files.flatMap(({ path, version, pending_seq }) =>
    [version, pending_seq].flatMap((one) => (one === null ? [] : [objectKey(space, path, one)])),
  );
  for (let at = 0; at < keys.length; at += DELETE_BATCH)
    await deps.bucket.delete(keys.slice(at, at + DELETE_BATCH)).catch(() => deps.log({ relay: "drop_failed" }));
  return true;
}

/**
 * Ends an `open` space for its devices at once and leaves its files to the janitor, which takes a space without devices at its
 * next runs: each file is a row to delete, and a script could have many full spaces deleted together. True when this ended it.
 */
async function emptySpace(deps: RelayDeps, space: string): Promise<boolean> {
  const [ended] = await deps.db.batch([
    deps.db
      .prepare(
        "UPDATE relay_space SET devices = 0, list_seq = list_seq + 1, join_lookup = NULL, join_blob = NULL, join_until = NULL WHERE id = ?1 AND devices > 0",
      )
      .bind(space),
    deps.db.prepare("DELETE FROM relay_device WHERE space = ?1").bind(space),
  ]);
  return ended?.meta.changes === 1;
}

export async function deleteSpaceRoute(
  deps: RelayDeps,
  request: RelayRequest,
  context: RequestContext,
): Promise<RelayResponse> {
  const auth = await authenticate(deps, request, { touch: false, leaving: "space" });
  if (auth.kind === "refused") return auth.response;
  const { space, open } = auth.device;
  const ended = await (open ? emptySpace(deps, space) : removeSpace(deps, space));
  if (ended) ring(deps, context, (live) => live.removed(space, null));
  return empty(204);
}
