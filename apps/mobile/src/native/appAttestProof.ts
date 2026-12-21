/**
 * How the iPhone and iPad prove they may start a relay space (docs/relay.md › Creating a space): App Attest (`appAttest.ts`) over
 * the client data the relay's gate `app-attest` checks, and where the server has it off or refuses it, `open`, a proof of work
 * (`openCreation`). A device whose App Attest can't (the Simulator, a Mac, a binary without the module) starts through `open`
 * alone. The work runs in slices on the app's thread, a timer turn apart, so the screen stays responsive.
 */
import { appAttestCreation, openCreation, type CreationProof, type RelayPlatform } from "@studium-autopilot/relay";
import type { AppAttest } from "./appAttest";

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
