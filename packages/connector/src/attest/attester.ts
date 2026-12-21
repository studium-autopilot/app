/**
 * One verifier per proof kind: what a device sends to show it is a genuine install of the app, checked over SHA-256 of client data
 * the asking gate supplies. Both gates take the same attesters, those whose switch is on: the link gate (`app/linkGate.ts`, client
 * data `linkClientData`) and the relay's space creation (`attestedGate`, client data `spaceClientData`). So a new kind is an
 * attester and its switch, never a change to either gate. A missing kind means `app-attest`: the apps already out send none.
 */

export type AttesterCheck = { ok: true } | { ok: false; reason: string };

export interface Attester {
  /** The proof's `kind`, as the app sends it. */
  kind: string;
  /**
   * Whether `proof` (the body's object as sent, `kind` included) attests a genuine install over SHA-256(`clientData`) at `now`.
   * A proof whose fields can't be read (a wrong type, bad base64, too large to decode) is `UNREADABLE`, so a gate can tell a
   * malformed request from a refused device.
   */
  verify(proof: Record<string, unknown>, clientData: string, now: number): Promise<AttesterCheck>;
  /** What a challenge's answer tells the device about the proof besides the challenge (`open`: the work's terms); none for most. */
  terms?: Record<string, unknown>;
}

export const UNREADABLE = "unreadable";

/** The kind a link's attestation without one means: App Attest, the only kind the apps already out know. */
export const DEFAULT_KIND = "app-attest";

/** A kind's form, the same at both gates: lowercase letters and hyphens, as the relay's challenge carries it. */
export const isProofKind = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z][a-z-]{0,31}$/.test(value);

/** What a gate answers for a kind whose switch is off: `app-attest` is `app_attest_off`, as the apps out today know it. */
export const kindOff = (kind: string): string => `${kind.replace(/-/g, "_")}_off`;

export const attesterOf = (attesters: readonly Attester[], kind: string): Attester | null =>
  attesters.find((one) => one.kind === kind) ?? null;
