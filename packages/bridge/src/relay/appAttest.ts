/**
 * Pure App Attest interface and creation-proof wiring shared across iOS/iPadOS and relay tests.
 */
import { appAttestCreation, openCreation, type CreationProof, type RelayPlatform } from "@studium-autopilot/relay";

export type Attested =
  | { kind: "ok"; keyId: string; object: string }
  /** This device or binary has no App Attest. */
  | { kind: "unsupported" }
  /** Apple's server didn't answer: a later try may work. */
  | { kind: "unavailable" }
  | { kind: "failed" };

export interface AppAttest {
  supported(): boolean;
  attest(clientDataHash: Uint8Array): Promise<Attested>;
}

const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function appAttestProof(
  platform: RelayPlatform,
  attest: AppAttest,
  pause: () => Promise<void> = nextTurn,
): CreationProof {
  const attested = appAttestCreation(platform, (hash) => attest.attest(hash));
  const open = openCreation(platform, pause);
  return {
    creation: () =>
      attest.supported() ? { kind: "gate", gate: attested, fallback: open } : { kind: "gate", gate: open },
  };
}
