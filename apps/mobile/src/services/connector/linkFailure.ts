/**
 * Why linking an assistant gave no code (docs/connector.md › App Attest, › Linking without an attestation, › Limits): each cause a
 * student should tell apart is its own reason, read from the error the server names, and the screens word each one
 * (`screens/settings/assistantText.ts#failureText`).
 */
import type { Call } from "@studium-autopilot/connector/client";

export type LinkFailure =
  /** No attestation here (Simulator, Mac, an old binary) or no connector in this build. */
  | "unsupported"
  | "offline"
  /** Apple's attestation server didn't answer, or the attestation failed on the device: App Attest's, so only an iPhone or iPad. */
  | "apple"
  /** Another attestation failed on the device (Android's keystore): never Apple's, so its words name no Apple. */
  | "other-attest"
  /** The server asks a proof of work this device refuses to try (more than a phone finishes within the challenge). */
  | "work"
  /** The server has linking through this device's proof switched off (403 `<kind>_off`: `app_attest_off`, `open_off`). */
  | "gate-off"
  /** The server refused the attestation or proof of work (403 `device_not_verified`). */
  | "not-verified"
  /** The proof came after its challenge's 5 minutes (403 `challenge_expired`). */
  | "expired"
  /** The proof made a link before (409 `challenge_used`). */
  | "used"
  /** The server has no room for new links (503 `connector_full`). */
  | "full"
  /** The day's new links are used, for everyone (503 `links_today`). */
  | "today"
  /** The day's links without an attestation are used (503 `open_links_today`). */
  | "open-today"
  /** Any other refusal. */
  | "refused"
  /** Too soon after the last code (30 s), or the day's 20 codes are used. */
  | "limited"
  /** The link was deleted on the server meanwhile. */
  | "gone"
  /**
   * This device couldn't keep the new link or build and seal its first upload (the Keychain, the database, the native AES), or a
   * step of the sheet threw: a new link is taken back.
   */
  | "broken";

export type LinkFailed = { kind: "failed"; reason: LinkFailure; retryAfter: number | null };

export const linkFailed = (reason: LinkFailure, retryAfter: number | null = null): LinkFailed => ({
  kind: "failed",
  reason,
  retryAfter,
});

/** The errors a refusal names, by their own reason. */
const REFUSALS: ReadonlyMap<string, LinkFailure> = new Map<string, LinkFailure>([
  ["device_not_verified", "not-verified"],
  ["challenge_expired", "expired"],
  ["challenge_used", "used"],
  ["connector_full", "full"],
  ["links_today", "today"],
  ["open_links_today", "open-today"],
]);

/** A call that didn't work, as the reason the screens word. */
export function linkFailureOf(call: Exclude<Call<unknown>, { kind: "ok" }>): LinkFailed {
  switch (call.kind) {
    case "offline":
      return linkFailed("offline");
    case "gone":
      return linkFailed("gone");
    case "limited":
      return linkFailed("limited", call.retryAfter);
    case "refused": {
      const named =
        REFUSALS.get(call.error) ?? (call.status === 403 && call.error.endsWith("_off") ? "gate-off" : null);
      return linkFailed(named ?? (call.status >= 500 ? "offline" : "refused"), call.retryAfter);
    }
  }
}
