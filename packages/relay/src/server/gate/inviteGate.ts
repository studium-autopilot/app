/**
 * Gate `invite`: the Worker's invite secret, for the e2e and tests only; it never goes into a build (docs/connector.md › The
 * invite). Both values are hashed and the digests compared without an early exit, so the time says nothing about a guess.
 */
import type { Platform } from "@studium-autopilot/connector";
import type { SpaceGate } from "./gate";

export function inviteGate(deps: { platform: Platform; invite: string }): SpaceGate {
  const digest = (text: string) => deps.platform.crypto.sha256(deps.platform.utf8Encode(text));
  return {
    kind: "invite",
    async verify({ proof }) {
      if (typeof proof.invite !== "string" || proof.invite.length > 256) return { ok: false, reason: "format" };
      const [given, expected] = await Promise.all([digest(proof.invite), digest(deps.invite)]);
      let difference = 0;
      for (let i = 0; i < expected.length; i++) difference |= (given[i] ?? 0) ^ (expected[i] ?? 0);
      return difference === 0 ? { ok: true, class: "invited" } : { ok: false, reason: "invite" };
    },
  };
}
