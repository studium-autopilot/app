/**
 * Gate `open` on the device (docs/relay.md › Creating a space): a proof of work over the client data, for a device that has no
 * attestation (Windows, a Mac, the Simulator, an Android whose hardware key can't attest) or whose attested gate is off or refused
 * (`createSpace`'s fallback). The challenge's answer names the work (`work: {bits, parts}`), so the server tunes it without a
 * build; terms outside what a server may ask, also more work than a phone finishes within the challenge's 5 minutes
 * (`WORK_TRIES`), are no proof (`gate-failed`), never tried. The work runs in slices with `pause` between them,
 * so the app's screen or the Windows main process goes on answering while it runs (seconds on a phone, less on a PC).
 */
import { OPEN_KIND, solveWork, workTermsOf } from "@studium-autopilot/connector/client";
import type { RelayPlatform } from "../platform";
import type { CreationGate } from "./create";

export function openCreation(platform: RelayPlatform, pause: () => Promise<void>): CreationGate {
  return {
    kind: OPEN_KIND,
    async prove(clientData, terms) {
      const work = workTermsOf(terms.work);
      if (work === null) return { kind: "failed", reason: "gate-failed" };
      const nonces = await solveWork(platform, clientData, work, pause);
      return nonces === null
        ? { kind: "failed", reason: "gate-failed" }
        : { kind: "proof", proof: { kind: OPEN_KIND, work: nonces } };
    },
  };
}
