/**
 * How the Windows app starts a relay space: through `open`, a proof of work, as every device without an attestation does (docs/
 * relay.md › Creating a space). The main process gives it (`apps/desktop/src/main/relay/`), which holds the space's secrets and
 * does the work in slices between its other tasks (`setImmediate`); the page's twin over its channels (`desktopRelayKeeper.ts`)
 * asks it to through its `relay:create` channel and never sees the proof.
 */
import { openCreation, type CreationProof, type RelayPlatform } from "@studium-autopilot/relay";

export const desktopCreation = (platform: RelayPlatform, pause: () => Promise<void>): CreationProof => {
  const gate = openCreation(platform, pause);
  return { creation: () => ({ kind: "gate", gate }) };
};
