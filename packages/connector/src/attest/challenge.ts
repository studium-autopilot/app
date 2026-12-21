/**
 * The challenge an attestation for `POST /v1/link` is made over (`POST /v1/link/challenge`). It is stateless, so asking for one
 * reads and writes nothing: `<link id>.<expiry ms>.<HMAC>`, the HMAC under the pepper. The link it makes gets that id, and the
 * store marks the id used for 5 minutes with the link, so an attestation sent twice meets the link it already made or, once that
 * link was deleted, its mark (409), and one kept past its 5 minutes is refused. It names no kind: the proof binds the challenge,
 * and the link gate checks the kind's switch again, so one issued for another kind gains nothing. Its MAC's label is still
 * `app-attest-challenge`, so the challenges out stay valid.
 */
import { base64url, fromBase64url, sameBytes } from "../bytes";
import type { ServerDeps } from "../deps";
import { isId, randomId } from "../keys";

export const CHALLENGE_MS = 5 * 60_000;

type Deps = Pick<ServerDeps, "platform" | "pepper" | "clock">;

const mac = (deps: Deps, id: string, expiresAt: number) =>
  deps.platform.crypto.hmacSha256(deps.pepper, deps.platform.utf8Encode(`app-attest-challenge\n${id}\n${expiresAt}`));

export async function issueChallenge(deps: Deps): Promise<{ challenge: string; expiresAt: number }> {
  const id = randomId(deps.platform);
  const expiresAt = deps.clock.now() + CHALLENGE_MS;
  return { challenge: `${id}.${expiresAt}.${base64url(await mac(deps, id, expiresAt))}`, expiresAt };
}

/** The link id a challenge stands for, when this server issued it and it hasn't run out; else null. */
export async function challengeLink(deps: Deps, challenge: unknown): Promise<string | null> {
  if (typeof challenge !== "string" || challenge.length > 128) return null;
  const [id, expiry, signature, extra] = challenge.split(".");
  if (extra !== undefined || !isId(id) || !/^[1-9]\d{0,15}$/.test(expiry ?? "")) return null;
  const expiresAt = Number(expiry);
  const given = fromBase64url(signature ?? "");
  if (given === null || !sameBytes(given, await mac(deps, id, expiresAt))) return null;
  return deps.clock.now() <= expiresAt && expiresAt - deps.clock.now() <= CHALLENGE_MS ? id : null;
}
