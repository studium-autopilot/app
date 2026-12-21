/**
 * Gate `open` (design §3.4, R8): a proof of work over the request's client data (`@studium-autopilot/connector`'s `openAttester`),
 * for a device without an attestation: Windows, a Mac, the Simulator, an Android whose hardware key can't attest. It proves only
 * that time was spent, so the space it makes is `open`: from a pool of its own (`OPEN`: 20 a UTC day, 200 at once) and limited
 * until an attested device joins (docs/relay.md › Creating a space). Its terms go to the device with each challenge, so the
 * Worker's switch `SYNC_OPEN` tunes the work without a build.
 */
import { openAttester, type WorkHashing, type WorkTerms } from "@studium-autopilot/connector";
import type { SpaceGate } from "./gate";

export function openGate(deps: { platform: WorkHashing; terms: WorkTerms }): SpaceGate {
  const attester = openAttester(deps.platform, deps.terms);
  return {
    kind: attester.kind,
    ...(attester.terms !== undefined ? { terms: attester.terms } : {}),
    async verify({ clientData, proof }) {
      const check = await attester.verify(proof, clientData, 0);
      return check.ok ? { ok: true, class: "open" } : { ok: false, reason: check.reason };
    },
  };
}
