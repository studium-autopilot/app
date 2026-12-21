/**
 * How an Android proves it may start a relay space or link the student's assistant (docs/relay.md › Creating a space,
 * docs/connector.md › Android key): its hardware key attestation (`keyAttest.android.ts`) over the gate's client data, and where
 * the server has `android-key` off or refuses it (an emulator's software root, a phone with an unlocked bootloader), `open`, a
 * proof of work. A binary without the module starts through `open` alone. The work runs in slices on the app's thread, a timer turn
 * apart, so the screen stays responsive.
 */
import {
  androidKeyCreation,
  openCreation,
  type CreationProof,
  type KeyAttestation,
  type RelayPlatform,
} from "@studium-autopilot/relay";

/** The device's key attestation: whether this binary has it, and a chain over a client-data hash. */
export interface KeyAttest {
  supported(): boolean;
  attest(clientDataHash: Uint8Array): Promise<KeyAttestation>;
}

const nextTurn = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export function androidKeyProof(
  platform: RelayPlatform,
  keys: KeyAttest,
  pause: () => Promise<void> = nextTurn,
): CreationProof {
  const attested = androidKeyCreation(platform, (hash) => keys.attest(hash));
  const open = openCreation(platform, pause);
  return {
    creation: () =>
      keys.supported() ? { kind: "gate", gate: attested, fallback: open } : { kind: "gate", gate: open },
  };
}
