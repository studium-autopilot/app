/**
 * Who is in a space: a member opens a join (`{lookup, blob}`, the space's one open join, 10 minutes), a new device takes it with
 * the code's lookup and its own token and gets the blob back, then seals its label for the slot it was given and sends it
 * (`PUT /v1/sync/label`). Any member removes any device; the last one's removal deletes the space. Each change a listing shows
 * raises `list_seq`, so a code screen waiting with `If-None-Match` sees the join, the label and a removal. A device that joins
 * may attest itself as it would to create a space (over `joinClientData`): an attested gate's yes lifts an `open` space's
 * limits for good (design §3b), anything else leaves the space as it was and the join goes in all the same. The attestation's
 * challenge is then used (`markUsed`): it lifts one space, the one it was first sent to.
 */
import { fromBase64url } from "@studium-autopilot/connector/client";
import { BOX_OVERHEAD } from "../box";
import { joinClientData } from "../creation";
import { LABEL_BYTES } from "../labels";
import { isRelayId } from "../parts";
import { authenticate } from "./auth";
import { markUsed, readChallenge } from "./challenge";
import { today, untilTomorrow, type RelayDeps, type RequestContext } from "./deps";
import { empty, json, objectBody, refusal, type RelayRequest, type RelayResponse } from "./http";
import { isLookup, isToken, newId, tokenHash } from "./ids";
import { LIMITS, TIMES } from "./limits";
import { ring } from "./live";
import { removeSpace } from "./space";
import { rowsOf } from "./storage";

const isBlob = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > Math.ceil((LIMITS.joinBlobBytes * 4) / 3)) return false;
  const bytes = fromBase64url(value);
  return bytes !== null && bytes.length > BOX_OVERHEAD && bytes.length <= LIMITS.joinBlobBytes;
};
const isSealedLabel = (value: unknown): value is string =>
  typeof value === "string" && fromBase64url(value)?.length === BOX_OVERHEAD + LABEL_BYTES;

/** Another space's open join under the same lookup: the index on it is unique, so the new one would fail the statement. */
const TAKEN = "SELECT 1 FROM relay_space WHERE join_lookup = ?2 AND id <> ?1";

/** `{lookup, blob}` → 201 `{expires_at}`, replacing the space's open join; a lookup another space's join holds → 409 `join_taken`. */
export async function openJoinRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  const auth = await authenticate(deps, request);
  if (auth.kind === "refused") return auth.response;
  const body = objectBody(request);
  if (!isLookup(body?.lookup) || !isBlob(body?.blob)) return refusal(400, "invalid_request");
  const day = today(deps);
  const until = deps.clock.now() + TIMES.joinMs;
  const { meta } = await deps.db
    .prepare(
      `UPDATE relay_space SET join_lookup = ?2, join_blob = ?3, join_until = ?4, joins = CASE WHEN join_day = ?5 THEN joins + 1 ELSE 1 END, join_day = ?5
       WHERE id = ?1 AND devices < ?6 AND (join_day IS NOT ?5 OR joins < ?7) AND NOT EXISTS (${TAKEN})`,
    )
    .bind(
      auth.device.space,
      body?.lookup as string,
      body?.blob as string,
      until,
      day,
      LIMITS.devices,
      LIMITS.joinsPerDay,
    )
    .run();
  if (meta.changes === 1) return json(201, { expires_at: until });
  const [space] = await rowsOf<{ devices: number; taken: number }>(
    deps.db
      .prepare(`SELECT devices, EXISTS (${TAKEN}) AS taken FROM relay_space WHERE id = ?1`)
      .bind(auth.device.space, body?.lookup as string),
  );
  if (space && space.devices >= LIMITS.devices) return refusal(409, "devices_full", { max: LIMITS.devices });
  if (space?.taken) return refusal(409, "join_taken");
  return refusal(429, "joins_today", { max: LIMITS.joinsPerDay }, { "retry-after": untilTomorrow(deps) });
}

/**
 * Whether the claim's `attestation` (`{challenge, proof}`, absent from a device that can't attest) is a genuine install's, by an
 * attested gate that is on, over `joinClientData` of its challenge and the new token: then its challenge, else null. Anything
 * else is no, logged by kind.
 */
async function attestsJoin(
  deps: RelayDeps,
  attestation: unknown,
  token: string,
): Promise<{ space: string; expiresAt: number } | null> {
  if (attestation === undefined) return null;
  const { challenge, proof } = (typeof attestation === "object" && attestation !== null ? attestation : {}) as Record<
    string,
    unknown
  >;
  const kind =
    typeof proof === "object" && proof !== null && !Array.isArray(proof)
      ? (proof as Record<string, unknown>).kind
      : undefined;
  const read = await readChallenge(deps, challenge);
  const gate = deps.gates.find((one) => one.kind === kind);
  if (!gate || read === null || read.kind !== kind) {
    deps.log({ relay: "join_attest_refused", reason: read === null ? "challenge" : "gate" });
    return null;
  }
  const verdict = await gate.verify({
    clientData: await joinClientData(deps.platform, challenge as string, token),
    proof: proof as Record<string, unknown>,
  });
  if (verdict.ok && verdict.class === "attested") return read;
  deps.log({ relay: "join_attest_refused", gate: gate.kind, reason: verdict.ok ? "class" : verdict.reason });
  return null;
}

/**
 * `{lookup, token, attestation?}` → 201 `{space, slot, blob}`: one statement takes the join, so of two claims one gets it; else
 * 404. With an attestation an attested gate takes, whose challenge lifted no other space, an `open` space becomes `attested` in
 * the same batch.
 */
export async function claimJoinRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  const body = objectBody(request);
  if (!isLookup(body?.lookup) || !isToken(body?.token)) return refusal(400, "invalid_request");
  const lookup = body.lookup as string;
  const now = deps.clock.now();
  const [open] = await rowsOf<{ id: string; join_blob: string; class: string }>(
    deps.db
      .prepare("SELECT id, join_blob, class FROM relay_space WHERE join_lookup = ?1 AND join_until > ?2")
      .bind(lookup, now),
  );
  if (!open) return refusal(404, "no_join");
  // Counted, never refused: the join may be the attested one that lifts the space out of the share.
  if (open.class === "open") deps.usage?.open();
  const upgrade = await attestsJoin(deps, body?.attestation, body.token as string);
  const slot = newId(deps.platform);
  const hash = await tokenHash(deps.platform, open.id, slot, body.token as string);
  const joined = "EXISTS (SELECT 1 FROM relay_device WHERE space = ?1 AND slot = ?2)";
  // The challenge's mark goes in first: a challenge used for another space, by a claim a moment before too, lifts nothing here.
  const lifts = `${joined} AND EXISTS (SELECT 1 FROM relay_used_challenge WHERE id = ?3 AND space = ?1)`;
  const [inserted] = await deps.db.batch([
    deps.db
      .prepare(
        `INSERT INTO relay_device (space, slot, token_hash, seen_day) SELECT id, ?3, ?4, ?5 FROM relay_space
         WHERE id = ?1 AND join_lookup = ?2 AND join_until > ?6 AND devices >= 1 AND devices < ?7`,
      )
      .bind(open.id, lookup, slot, hash, today(deps), now, LIMITS.devices),
    // Before the space row changes its class: the pool's count of `open` spaces standing.
    ...(upgrade
      ? [
          ...markUsed(deps, upgrade, open.id, slot),
          deps.db
            .prepare(
              `UPDATE relay_totals SET open_spaces = open_spaces - 1 WHERE id = 1 AND ${lifts} AND EXISTS (SELECT 1 FROM relay_space WHERE id = ?1 AND class = 'open')`,
            )
            .bind(open.id, slot, upgrade.space),
        ]
      : []),
    deps.db
      .prepare(
        `UPDATE relay_space SET devices = devices + 1, list_seq = list_seq + 1, join_lookup = NULL, join_blob = NULL, join_until = NULL,
           class = CASE WHEN class = 'open' AND ${lifts} THEN 'attested' ELSE class END
         WHERE id = ?1 AND ${joined}`,
      )
      .bind(open.id, slot, upgrade?.space ?? null),
  ]);
  if (inserted?.meta.changes !== 1) return refusal(404, "no_join");
  return json(201, { space: open.id, slot, blob: open.join_blob });
}

/** `{label}`: the device's label, sealed for its own space and slot (`sealLabel`) → 204. */
export async function labelRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  const auth = await authenticate(deps, request, { touch: false });
  if (auth.kind === "refused") return auth.response;
  const label = objectBody(request)?.label;
  if (!isSealedLabel(label)) return refusal(400, "invalid_request");
  const { space, slot } = auth.device;
  await deps.db.batch([
    deps.db
      .prepare("UPDATE relay_device SET label = ?3, seen_day = ?4 WHERE space = ?1 AND slot = ?2")
      .bind(space, slot, label, today(deps)),
    deps.db.prepare("UPDATE relay_space SET list_seq = list_seq + 1 WHERE id = ?1").bind(space),
  ]);
  return empty(204);
}

/**
 * Clears up to `max` joins whose 10 minutes passed, found through the partial index of open joins (`relay_space_join`), so a
 * wrapped key is gone within the hour after a code ran out, not only when a claim or a new code replaces it. The cap is a subselect:
 * SQLite's `UPDATE … LIMIT` needs a compile flag. Returns how many it cleared.
 */
export async function clearExpiredJoins(deps: RelayDeps, max: number): Promise<number> {
  const { meta } = await deps.db
    .prepare(
      `UPDATE relay_space SET join_lookup = NULL, join_blob = NULL, join_until = NULL
       WHERE id IN (SELECT id FROM relay_space INDEXED BY relay_space_join WHERE join_lookup IS NOT NULL AND join_until < ?1 LIMIT ?2)`,
    )
    .bind(deps.clock.now(), max)
    .run();
  return meta.changes;
}

/**
 * Removes the device in `slot` of `space`, the caller's own or another's. Its credential ends at once. The last device's removal
 * clears the space's open join and deletes the space (`later`: the janitor does, as for an `open` space deleted whole); a removal that leaves one device starts its lone days. False when the slot
 * isn't there.
 */
export async function removeDevice(
  deps: RelayDeps,
  space: string,
  slot: string,
  { later = false }: { later?: boolean } = {},
): Promise<boolean> {
  const [counted] = await deps.db.batch([
    deps.db
      .prepare(
        `UPDATE relay_space SET devices = devices - 1, list_seq = list_seq + 1, lone_day = CASE WHEN devices = 2 THEN ?3 ELSE lone_day END,
           lone_at = CASE WHEN devices = 2 THEN ?4 ELSE lone_at END,
           join_lookup = CASE WHEN devices = 1 THEN NULL ELSE join_lookup END, join_blob = CASE WHEN devices = 1 THEN NULL ELSE join_blob END,
           join_until = CASE WHEN devices = 1 THEN NULL ELSE join_until END
         WHERE id = ?1 AND EXISTS (SELECT 1 FROM relay_device WHERE space = ?1 AND slot = ?2) RETURNING devices`,
      )
      .bind(space, slot, today(deps), deps.clock.now()),
    deps.db.prepare("DELETE FROM relay_device WHERE space = ?1 AND slot = ?2").bind(space, slot),
  ]);
  const left = (counted?.results?.[0] as { devices?: number } | undefined)?.devices;
  if (left === undefined) return false;
  // The space goes only while it has no device: its open join was cleared with the last one, so none can come in between.
  if (left === 0 && !later) await removeSpace(deps, space, { sql: "devices = 0", values: [] });
  return true;
}

export async function removeDeviceRoute(
  deps: RelayDeps,
  request: RelayRequest,
  slot: string,
  context: RequestContext,
): Promise<RelayResponse> {
  const auth = await authenticate(deps, request, { touch: false, leaving: { slot } });
  if (auth.kind === "refused") return auth.response;
  if (!isRelayId(slot)) return refusal(404, "no_device");
  const { space, open } = auth.device;
  if (!(await removeDevice(deps, space, slot, { later: open }))) return refusal(404, "no_device");
  ring(deps, context, (live) => live.removed(space, slot));
  return empty(204);
}
