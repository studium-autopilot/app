/**
 * Gate `<attester's kind>`: a genuine-install proof over the request's client data (the challenge, which names the space, and the
 * hash of T), checked by the connector's attester of that kind, the same one the link gate asks (docs/connector.md › App Attest).
 * Every attester whose switch is on is such a gate, so a new kind needs no gate of its own. The proof is the body's `proof` as sent.
 */
import type { Attester, Platform } from "@studium-autopilot/connector";
import type { Clock } from "@studium-autopilot/core";
import type { SpaceGate } from "./gate";

export function attestedGate(deps: { platform: Platform; clock: Clock; attester: Attester }): SpaceGate {
  return {
    kind: deps.attester.kind,
    async verify({ clientData, proof }) {
      const check = await deps.attester.verify(proof, clientData, deps.clock.now());
      return check.ok ? { ok: true, class: "attested" } : { ok: false, reason: check.reason };
    },
  };
}
