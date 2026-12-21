/**
 * Adding a device by its join code (docs/relay.md › Routes): a member draws a code, seals what a new device needs under it
 * (`sealJoin`: the space, S, its own slot and sealed label) and leaves that with the server for 10 minutes; the new device types
 * the code, claims the join with a token it drew and opens what the member left. The server sees only the code's lookup, never the
 * code. Both sides then send their own label, sealed for their slot (`sendLabel`), so each can name the other. A device with an
 * attested gate attests itself as it joins, which lifts an `open` space's limits (docs/relay.md › Creating a space); a join
 * never fails by that, and waits for it `JOIN_ATTEST_MS` at most: App Attest asks Apple's server, which may not answer while ours
 * does.
 */
import { base64url } from "@studium-autopilot/connector/client";
import { joinClientData } from "../creation";
import { joinLookup, openJoin, sealJoin } from "../join";
import { formatJoinCode, newJoinCode, readJoinCode } from "../joinCode";
import { deriveSpaceKeys } from "../keys";
import { openLabel, sealLabel } from "../labels";
import { isRelayId } from "../parts";
import { failureOf } from "./answers";
import type { CreationGate } from "./create";
import {
  asMember,
  bodyOf,
  failed,
  jsonBody,
  SETUP_MS,
  type ClientDeps,
  type SetupFailed,
  type SpaceSecret,
} from "./http";

const TOKEN_BYTES = 32;
/** How long a join waits for its gate's proof before it claims without one: App Attest takes under 2 s where Apple answers. */
const JOIN_ATTEST_MS = 10_000;

/** The code as the member shows it (`K7Q2M 9XH4T 3RW8B ZP6NA`), and when the server drops it (ms since 1970). */
export type Issued = { kind: "code"; code: string; expiresAt: number } | SetupFailed;

/** A code for a new device; it replaces the space's open one. `label`: this device's own, which the new device shows. */
export async function issueJoin(deps: ClientDeps, member: SpaceSecret, label: string): Promise<Issued> {
  const keys = await deriveSpaceKeys(deps.platform, member.key);
  if (keys.kind !== "ok") return failed("broken");
  const sealed = await sealLabel(deps.platform, keys.keys, member, label);
  if (sealed.kind !== "sealed") return failed("broken");
  const code = newJoinCode(deps.platform);
  const join = await sealJoin(deps.platform, code, {
    space: member.space,
    spaceKey: member.key,
    slot: member.slot,
    sealedLabel: sealed.sealedLabel,
  });
  if (join.kind !== "sealed") return failed("broken");
  const answer = await asMember(deps, member, {
    method: "POST",
    path: "join",
    ...jsonBody({ lookup: join.lookup, blob: join.blob }),
  });
  if (!answer) return failed("offline");
  if (answer.status !== 201) return failureOf(deps.platform, answer);
  const expiresAt = bodyOf(deps.platform, answer)?.expires_at;
  if (typeof expiresAt !== "number" || !Number.isSafeInteger(expiresAt)) return failed("broken", answer);
  return { kind: "code", code: formatJoinCode(code), expiresAt };
}

/** The new member, and the label of the member whose code it was (null when it doesn't open). */
export type Claimed = { kind: "joined"; space: SpaceSecret; by: string | null } | SetupFailed;

/** A join's attestation, none, or why the join can't go on. */
type Attestation = { kind: "attested"; attestation: Record<string, unknown> } | { kind: "none" } | SetupFailed;
const NONE: Attestation = { kind: "none" };

/**
 * `gate`'s proof over `joinClientData` for the new token, with its challenge; none when there is none (the gate off or refused, its
 * proof failed or not within `JOIN_ATTEST_MS`). The relay unreachable, or refusing every request or new devices, fails the join
 * itself: its claim would only meet the same.
 */
async function joinAttestation(deps: ClientDeps, gate: CreationGate, token: string): Promise<Attestation> {
  const asked = await deps.http({
    method: "POST",
    path: "challenge",
    ...jsonBody({ kind: gate.kind }),
    timeoutMs: SETUP_MS,
  });
  if (!asked) return failed("offline");
  if (asked.status !== 200) {
    const failure = failureOf(deps.platform, asked);
    return failure.reason === "paused" || failure.reason === "new-devices" ? failure : NONE;
  }
  const { challenge, ...terms } = bodyOf(deps.platform, asked) ?? {};
  if (typeof challenge !== "string") return NONE;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), JOIN_ATTEST_MS)));
  // A proof that fails after the time ran out rejects unheard: it is caught here, never left unhandled.
  const proving = gate.prove(await joinClientData(deps.platform, challenge, token), terms).catch(() => null);
  const proof = await Promise.race([proving, late]).finally(() => clearTimeout(timer));
  return proof?.kind === "proof" ? { kind: "attested", attestation: { challenge, proof: proof.proof } } : NONE;
}

/**
 * Joins the space whose code was typed (any spelling `readJoinCode` takes). The caller keeps the secret it returns, then sends its
 * label (`sendLabel`). A join that doesn't open with the code (a server that swapped it) is taken back: this device's new slot is
 * deleted again, and nothing is kept. `attest`: this device's attested gate, whose proof goes with the claim when it can give one.
 */
export async function claimJoin(deps: ClientDeps, typed: string, attest?: CreationGate): Promise<Claimed> {
  const read = readJoinCode(typed);
  if (read.kind !== "ok") return failed("code");
  const token = base64url(deps.platform.crypto.randomBytes(TOKEN_BYTES));
  const lookup = await joinLookup(deps.platform, read.code);
  const attested = attest ? await joinAttestation(deps, attest, token) : NONE;
  if (attested.kind === "failed") return attested;
  const claim = { lookup, token, ...(attested.kind === "attested" ? { attestation: attested.attestation } : {}) };
  const answer = await deps.http({ method: "POST", path: "join/claim", ...jsonBody(claim), timeoutMs: SETUP_MS });
  if (!answer) return failed("offline");
  if (answer.status !== 201) return failureOf(deps.platform, answer);
  const { space, slot, blob } = bodyOf(deps.platform, answer) ?? {};
  if (
    typeof space !== "string" ||
    typeof slot !== "string" ||
    typeof blob !== "string" ||
    !isRelayId(space) ||
    !isRelayId(slot)
  )
    return failed("broken", answer);
  const opened = await openJoin(deps.platform, read.code, blob);
  if (opened.kind !== "ok" || opened.payload.space !== space) {
    await asMember(deps, { space, slot, token }, { method: "DELETE", path: `devices/${slot}` });
    return failed("broken", answer);
  }
  const joined: SpaceSecret = { space, slot, token, key: opened.payload.spaceKey };
  const keys = await deriveSpaceKeys(deps.platform, joined.key);
  const by =
    keys.kind === "ok"
      ? await openLabel(deps.platform, keys.keys, { space, slot: opened.payload.slot }, opened.payload.sealedLabel)
      : null;
  return { kind: "joined", space: joined, by: by?.kind === "ok" ? by.label : null };
}

export type Sent = { kind: "ok" } | SetupFailed;

/** This device's label, sealed for its own space and slot, so the device list names it. */
export async function sendLabel(deps: ClientDeps, member: SpaceSecret, label: string): Promise<Sent> {
  const keys = await deriveSpaceKeys(deps.platform, member.key);
  const sealed = keys.kind === "ok" ? await sealLabel(deps.platform, keys.keys, member, label) : null;
  if (sealed?.kind !== "sealed") return failed("broken");
  const answer = await asMember(deps, member, {
    method: "PUT",
    path: "label",
    ...jsonBody({ label: sealed.sealedLabel }),
  });
  if (!answer) return failed("offline");
  return answer.status === 204 ? { kind: "ok" } : failureOf(deps.platform, answer);
}
