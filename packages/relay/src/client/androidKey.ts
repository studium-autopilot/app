/**
 * Gate `android-key` on the device (docs/connector.md › Android key): the phone's secure hardware attests a fresh key whose
 * attestation challenge is SHA-256 of the gate's client data, and the proof is the certificate chain as Android returns it, leaf
 * first, each certificate standard base64 DER. The same gate proves a new space (`spaceClientData`), a join (`joinClientData`) and,
 * on Android, a new link to the student's assistant (`linkClientData`): the server's one attester checks all three.
 */
import type { RelayPlatform } from "../platform";
import type { CreationGate } from "./create";

/** The gate's kind on the server, as the connector's registry names it. */
export const ANDROID_KEY_KIND = "android-key";

/**
 * What the device's key attestation answers for a client-data hash: the chain, or `unsupported` (no module in this binary, an
 * Android without key attestation), or `failed` (the keystore refused this time).
 */
export type KeyAttestation = { kind: "ok"; chain: string[] } | { kind: "unsupported" } | { kind: "failed" };

export function androidKeyCreation(
  platform: RelayPlatform,
  attest: (clientDataHash: Uint8Array) => Promise<KeyAttestation>,
): CreationGate {
  return {
    kind: ANDROID_KEY_KIND,
    async prove(clientData) {
      const attested = await attest(await platform.crypto.sha256(platform.utf8Encode(clientData)));
      if (attested.kind === "ok") return { kind: "proof", proof: { kind: ANDROID_KEY_KIND, chain: attested.chain } };
      return { kind: "failed", reason: attested.kind === "unsupported" ? "gate-unsupported" : "gate-failed" };
    },
  };
}
