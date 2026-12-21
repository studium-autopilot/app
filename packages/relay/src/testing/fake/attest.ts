/**
 * Test support: a stand-in for App Attest on both sides, for the devices' tests on the fake. Apple's attestation over a hash is the
 * base64url of that hash here, and the fake's `app-attest` gate takes a proof only when it is that of the request's client data
 * (the challenge and token sent, under the step's label): a proof made over another challenge, token or step is refused, as
 * Apple's would be.
 */
import { base64url } from "@studium-autopilot/connector/client";
import type { Platform } from "@studium-autopilot/connector";
import type { Attestation } from "../../client/create";
import type { SpaceGate } from "../../server";

/** The device's side: an attestation over `hash`. */
export const fakeAttest = async (hash: Uint8Array): Promise<Attestation> => ({
  kind: "ok",
  keyId: base64url(new Uint8Array(32).fill(7)),
  object: base64url(hash),
});

/** The server's side: gate `app-attest`, checking what `fakeAttest` made. */
export function fakeAppAttestGate(platform: Platform): SpaceGate {
  return {
    kind: "app-attest",
    async verify({ clientData, proof }) {
      const hash = await platform.crypto.sha256(platform.utf8Encode(clientData));
      return proof.object === base64url(hash) ? { ok: true, class: "attested" } : { ok: false, reason: "attestation" };
    },
  };
}
