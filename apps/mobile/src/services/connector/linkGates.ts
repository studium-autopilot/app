/**
 * A new link proved through this device's gates in order (docs/connector.md › Kinds, › Linking without an attestation): Android's
 * hardware key attestation (`android-key`), then `open`, a proof of work, as Android starts a relay space (`native/androidKeyProof.ts`,
 * the same `CreationProof`). Each gate asks a challenge naming its kind, so the server checks that kind's switch and names an `open`
 * challenge's work. The first gate unsupported on this device, switched off on the server (403 `<kind>_off`) or refused (403
 * `device_not_verified`) moves the link to the fallback once, with one more challenge; never back, never twice, and never for any
 * other failure, which ends the try as it is. An iPhone or iPad links through App Attest instead (`link.ts`).
 */
import {
  linkClientData,
  OPEN_KIND,
  type Call,
  type LinkClient,
  type LinkCreated,
} from "@studium-autopilot/connector/client";
import type { CreationGate, CreationProof } from "@studium-autopilot/relay";
import { linkFailed, linkFailureOf, type LinkFailed, type LinkFailure } from "./linkFailure";

export type Made = { kind: "made"; created: LinkCreated } | LinkFailed;

type Tried =
  | { kind: "made"; created: LinkCreated }
  | { kind: "call"; call: Exclude<Call<unknown>, { kind: "ok" }> }
  | { kind: "no-proof"; unsupported: boolean };

/** What the link gate answers for a kind whose switch is off: `android-key` is `android_key_off` (`kindOff` on the server). */
const offError = (kind: string) => `${kind.replace(/-/g, "_")}_off`;

async function through(client: LinkClient, gate: CreationGate, key: Uint8Array, secret: string): Promise<Tried> {
  const challenge = await client.challenge(gate.kind);
  if (challenge.kind !== "ok") return { kind: "call", call: challenge };
  const proved = await gate.prove(linkClientData(challenge.value.challenge, secret), challenge.value.terms);
  if (proved.kind === "failed") return { kind: "no-proof", unsupported: proved.reason === "gate-unsupported" };
  const created = await client.link({
    key,
    secret,
    proof: { challenge: challenge.value.challenge, proof: proved.proof },
  });
  return created.kind === "ok" ? { kind: "made", created: created.value } : { kind: "call", call: created };
}

function movesOn(tried: Tried, gate: CreationGate): boolean {
  if (tried.kind === "no-proof") return tried.unsupported;
  if (tried.kind !== "call" || tried.call.kind !== "refused" || tried.call.status !== 403) return false;
  return tried.call.error === "device_not_verified" || tried.call.error === offError(gate.kind);
}

/** A proof this device couldn't give, by the gate it tried: the work's, or an attestation's (never Apple's: that is `link.ts`). */
const noProof = (gate: CreationGate, unsupported: boolean): LinkFailure =>
  unsupported ? "unsupported" : gate.kind === OPEN_KIND ? "work" : "other-attest";

/** A new link with `key` and `secret` (K and U), through `proof`'s gates; or why none was made. */
export async function linkThroughGates(
  client: LinkClient,
  proof: CreationProof,
  key: Uint8Array,
  secret: string,
): Promise<Made> {
  const creation = proof.creation();
  if (creation.kind !== "gate") return linkFailed("unsupported");
  let gate = creation.gate;
  let tried = await through(client, gate, key, secret);
  if (creation.fallback && movesOn(tried, gate)) {
    gate = creation.fallback;
    tried = await through(client, gate, key, secret);
  }
  if (tried.kind === "made") return tried;
  return tried.kind === "call" ? linkFailureOf(tried.call) : linkFailed(noProof(gate, tried.unsupported));
}
