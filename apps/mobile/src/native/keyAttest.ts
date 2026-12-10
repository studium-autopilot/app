/**
 * Android's hardware key attestation, as the AI connector's link uses it (`services/connector/link.ts`). iOS and the web have
 * none: an iPhone or iPad links through App Attest (`appAttest.ts`), so `ConnectorDeps.proof` stays unset there. Android's binding
 * is `keyAttest.android.ts`.
 */
import type { CreationProof } from "@studium-autopilot/relay";

/** The gates a new link proves itself through on this platform; none: App Attest's own path. */
export const nativeLinkProof = (): CreationProof | null => null;
