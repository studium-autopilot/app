/**
 * Android's side of `appAttest.ts`: App Attest is Apple's, and Android's key attestation comes in a later unit. Until then this
 * device can't attest, as a binary without the module: `supported()` is false and the app offers no link that needs it.
 */
import type { AppAttest } from "./appAttest";

export type { AppAttest, Attested } from "./appAttest";

export function nativeAppAttest(): AppAttest {
  return { supported: () => false, attest: async () => ({ kind: "unsupported" }) };
}
