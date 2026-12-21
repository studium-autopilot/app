/**
 * The challenge a creation proof is made over (`POST /v1/sync/challenge`): `<space id>.<kind>.<expiry ms>.<mac>`, the MAC an
 * HMAC under the pepper. Nothing is stored when it is issued. The space created with it gets that id, and the creation, or a join
 * it attests, marks it used until it runs out (`relay_used_challenge`), also after that space is deleted: one proof makes at
 * most one space and lifts at most one, and a second `POST /v1/sync/space` with it meets 409 `challenge_used`.
 */
import { isProofKind } from "@studium-autopilot/connector";
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { isRelayId } from "../parts";
import type { RelayDeps } from "./deps";
import type { RelayStatement } from "./storage";
import { newId, sameText } from "./ids";
import { TIMES } from "./limits";

const mac = async (deps: RelayDeps, space: string, kind: string, expiry: number) =>
  base64url(
    await deps.platform.crypto.hmacSha256(
      deps.pepper,
      deps.platform.utf8Encode(`relay-space-challenge\n${space}\n${kind}\n${expiry}`),
    ),
  );

export async function issueChallenge(deps: RelayDeps, kind: string): Promise<{ challenge: string; expiresAt: number }> {
  const space = newId(deps.platform);
  const expiresAt = deps.clock.now() + TIMES.challengeMs;
  return { challenge: `${space}.${kind}.${expiresAt}.${await mac(deps, space, kind, expiresAt)}`, expiresAt };
}

/** The space and gate kind a challenge stands for, and its expiry, when this server issued it and it hasn't run out; else null. */
export async function readChallenge(
  deps: RelayDeps,
  challenge: unknown,
): Promise<{ space: string; kind: string; expiresAt: number } | null> {
  if (typeof challenge !== "string" || challenge.length > 200) return null;
  const [space = "", kind = "", expiry = "", signature = "", extra] = challenge.split(".");
  if (
    extra !== undefined ||
    !isRelayId(space) ||
    !isProofKind(kind) ||
    !/^[1-9]\d{0,15}$/.test(expiry) ||
    fromBase64url(signature) === null
  )
    return null;
  const expiresAt = Number(expiry);
  if (!sameText(signature, await mac(deps, space, kind, expiresAt))) return null;
  const left = expiresAt - deps.clock.now();
  return left >= 0 && left <= TIMES.challengeMs ? { space, kind, expiresAt } : null;
}

/** Whether the challenge naming `?1` was used: SQL for a statement's condition. */
export const UNUSED = "NOT EXISTS (SELECT 1 FROM relay_used_challenge WHERE id = ?1)";

/**
 * A batch's statements that mark `challenge` used for `space` until it runs out, where the device in `slot` went in with this
 * batch, after clearing the marks that ran out. A mark there already stays as it is: the challenge was used for its space.
 */
export function markUsed(
  deps: RelayDeps,
  challenge: { space: string; expiresAt: number },
  space: string,
  slot: string,
): RelayStatement[] {
  return [
    deps.db.prepare("DELETE FROM relay_used_challenge WHERE until < ?1").bind(deps.clock.now()),
    deps.db
      .prepare(
        `INSERT INTO relay_used_challenge (id, space, until) SELECT ?3, ?1, ?4 WHERE EXISTS (SELECT 1 FROM relay_device WHERE space = ?1 AND slot = ?2)
         ON CONFLICT (id) DO NOTHING`,
      )
      .bind(space, slot, challenge.space, challenge.expiresAt),
  ];
}
