/**
 * Android's side of `keyAttest.ts`: the key-attest module (`modules/key-attest`) makes a fresh EC P-256 key in the phone's
 * StrongBox or TEE with SHA-256 of the gate's client data as its attestation challenge, returns its certificate chain (leaf first,
 * standard base64 DER) and deletes the key. A link to the student's assistant and a relay space go through it first and through
 * `open` where it can't (`androidKeyProof.ts`). A binary without the module has `open` alone.
 */
import { requireOptionalNativeModule } from "expo";
import type { CreationProof } from "@studium-autopilot/relay";
import { androidKeyProof, type KeyAttest } from "./androidKeyProof";
import { relayPlatform } from "./sealing";

interface KeyAttestModule {
  attest(challenge: Uint8Array): Promise<string[]>;
}

export function nativeKeyAttest(): KeyAttest {
  const native = requireOptionalNativeModule<KeyAttestModule>("KeyAttest");
  return {
    // Every Android the app runs on (API 24 and later) can ask for an attestation; whether one comes, the module says per call.
    supported: () => native !== null,
    async attest(clientDataHash) {
      if (!native) return { kind: "unsupported" };
      try {
        const chain = await native.attest(clientDataHash);
        return Array.isArray(chain) && chain.length > 0 && chain.every((der) => typeof der === "string")
          ? { kind: "ok", chain }
          : { kind: "failed" };
      } catch (error) {
        // Only the error's kind, never anything else it carries.
        return String((error as { code?: unknown } | null)?.code ?? "").includes("UNSUPPORTED")
          ? { kind: "unsupported" }
          : { kind: "failed" };
      }
    },
  };
}

export const nativeLinkProof = (): CreationProof | null => androidKeyProof(relayPlatform, nativeKeyAttest());
