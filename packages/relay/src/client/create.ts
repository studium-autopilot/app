/**
 * Starting a space (docs/relay.md › Creating a space): the server's challenge, which names the new space, then a proof over it
 * through a creation gate, then the space with this device as its first member. S is drawn here, on the device, and never sent.
 * Which proof a device can give is its platform's, passed in as a `CreationProof`, so the steps that start a space know no kind:
 * App Attest on iPhone and iPad (`appAttestCreation`), a proof of work where a device has no attestation (`openCreation`), each
 * device its gates in order. A gate this device can't give (`gate-unsupported`), one the server has switched off (`gate_off`) or
 * whose proof it refused (`proof_refused`) moves the step to the next gate once, with a new challenge; never back, never twice.
 */
import { base64url } from "@studium-autopilot/connector/client";
import { spaceClientData } from "../creation";
import { newSpaceKey } from "../keys";
import { isRelayId } from "../parts";
import type { RelayPlatform } from "../platform";
import { failureOf } from "./answers";
import { bodyOf, failed, jsonBody, SETUP_MS, type ClientDeps, type SetupFailed, type SpaceSecret } from "./http";

const TOKEN_BYTES = 32;

/** A proof over the client data, or why this device can't give one. */
export type Proof =
  | { kind: "proof"; proof: Record<string, unknown> }
  | { kind: "failed"; reason: "gate-unsupported" | "gate-failed" };

/** A way to prove that this device may create a space: the gate's kind on the server and the proof. */
export interface CreationGate {
  kind: string;
  /**
   * The proof over `clientData` (`spaceClientData` to create, `joinClientData` to attest a join), given what the challenge's
   * answer says besides the challenge (`terms`: an `open` challenge's work).
   */
  prove(clientData: string, terms: Record<string, unknown>): Promise<Proof>;
}

/**
 * Why this device can't start a space, which the app words: `unsupported`, no gate takes it: its binary has no relay, or its
 * platform can give no gate's proof. A member's code joins it.
 */
export type CreationUnavailable = "unsupported";

export type NoCreation = { kind: "unavailable"; reason: CreationUnavailable };
/**
 * Whether this device can start a space now: through `gate`, and where that one is unsupported here, off or refused, through
 * `fallback` (the design's order: an attested kind first, then `open`); or not and why.
 */
export type Creation = { kind: "gate"; gate: CreationGate; fallback?: CreationGate } | NoCreation;

/**
 * What a device brings to start a space, one per device kind and passed in: a new kind is a new provider and its wiring. Asked at
 * each step, so a device that loses its gate (a binary without the module) says so then.
 */
export interface CreationProof<C extends Creation = Creation> {
  creation(): C;
}

/** A device kind that can't start a space, for `reason`. */
export const noCreation = (reason: CreationUnavailable): CreationProof<NoCreation> => ({
  creation: () => ({ kind: "unavailable", reason }),
});

/** What App Attest answers for a client-data hash: the key's id and the attestation object, standard base64 as Apple writes them. */
export type Attestation =
  | { kind: "ok"; keyId: string; object: string }
  | { kind: "unsupported" }
  | { kind: "unavailable" }
  | { kind: "failed" };

/** Gate `app-attest`: App Attest over the hash of the client data (the challenge and the hash of T). */
export function appAttestCreation(
  platform: RelayPlatform,
  attest: (clientDataHash: Uint8Array) => Promise<Attestation>,
): CreationGate {
  return {
    kind: "app-attest",
    async prove(clientData) {
      const attested = await attest(await platform.crypto.sha256(platform.utf8Encode(clientData)));
      if (attested.kind === "ok")
        return { kind: "proof", proof: { kind: "app-attest", key_id: attested.keyId, object: attested.object } };
      return { kind: "failed", reason: attested.kind === "unsupported" ? "gate-unsupported" : "gate-failed" };
    },
  };
}

export type Created = { kind: "created"; space: SpaceSecret } | SetupFailed;

/** Whether a gate's failure sends the step on to the next gate: this device can't give it, or the server took it as no proof. */
function movesOn(deps: ClientDeps, failure: SetupFailed): boolean {
  if (failure.reason === "gate-unsupported") return true;
  const error =
    failure.answer && failure.answer.status === 403 ? bodyOf(deps.platform, failure.answer)?.error : undefined;
  return error === "gate_off" || error === "proof_refused";
}

/**
 * A new space with this device in it, through `gate`, else once through `fallback` (`Creation`). The caller keeps the secret
 * before anything else (`sendLabel`, a code) goes out.
 */
export async function createSpace(deps: ClientDeps, gate: CreationGate, fallback?: CreationGate): Promise<Created> {
  const first = await createThrough(deps, gate);
  return first.kind === "failed" && fallback && movesOn(deps, first) ? createThrough(deps, fallback) : first;
}

async function createThrough(deps: ClientDeps, gate: CreationGate): Promise<Created> {
  const asked = await deps.http({
    method: "POST",
    path: "challenge",
    ...jsonBody({ kind: gate.kind }),
    timeoutMs: SETUP_MS,
  });
  if (!asked) return failed("offline");
  if (asked.status !== 200) return failureOf(deps.platform, asked);
  const { challenge, ...terms } = bodyOf(deps.platform, asked) ?? {};
  if (typeof challenge !== "string") return failed("broken", asked);
  const token = base64url(deps.platform.crypto.randomBytes(TOKEN_BYTES));
  const proof = await gate.prove(await spaceClientData(deps.platform, challenge, token), terms);
  if (proof.kind === "failed") return failed(proof.reason);
  const made = await deps.http({
    method: "POST",
    path: "space",
    ...jsonBody({ challenge, token, proof: proof.proof }),
    timeoutMs: SETUP_MS,
  });
  if (!made) return failed("offline");
  if (made.status !== 201) return failureOf(deps.platform, made);
  const { space, slot } = bodyOf(deps.platform, made) ?? {};
  if (typeof space !== "string" || typeof slot !== "string" || !isRelayId(space) || !isRelayId(slot))
    return failed("broken", made);
  return { kind: "created", space: { space, slot, token, key: newSpaceKey(deps.platform) } };
}
