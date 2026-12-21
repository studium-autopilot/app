/**
 * Why a relay step failed, as the app names it for its words (`screens/settings/relayText.ts`). The client's reason
 * (`SetupFailure`) says how to obey the answer, and the package reads that once for every device kind (`refusalOf`); one reason
 * there can stand for several causes a student should tell apart, so this names the cause:
 * - by the error the server sends (docs/relay.md › Creating a space, › Budgets and the brake): a refused creation gate as
 *   `gate-off`, `proof-refused`, `challenge-expired` or `challenge-used` (`proof` only for a refusal the app doesn't know), and the
 *   open gate's pool (`open_full`) as `open-full` apart from `new-devices` (`relay_full`: the brake, or the day's creations);
 * - by the gate whose proof this device couldn't give: `attest` App Attest (Apple's, so only an iPhone or iPad meets it), `work`
 *   the proof of work, `other-attest` any other attestation kind. A device that doesn't use App Attest is never told of Apple.
 */
import { OPEN_KIND } from "@studium-autopilot/connector/client";
import type { ClientAnswer, CreationGate, RelayPlatform, SetupFailed, SetupFailure } from "@studium-autopilot/relay";

export type RelayFailure =
  | Exclude<SetupFailure, "gate-unsupported" | "gate-failed">
  | "gate-off"
  | "proof-refused"
  | "challenge-expired"
  | "challenge-used"
  | "open-full"
  | "attest"
  | "work"
  | "other-attest"
  /** Before any request: demo mode. */
  | "demo"
  /** A build without the relay, or one whose `CreationProof` can give no gate's proof. */
  | "unsupported"
  /** This device holds no space: restored without its Keychain item, or left meanwhile. */
  | "no-key";

/** The gate kind App Attest's proof goes through (`appAttestCreation`). */
const APP_ATTEST_KIND = "app-attest";

/** What a 403 or 409 of the creation gate names. */
const GATE_ERRORS: ReadonlyMap<string, RelayFailure> = new Map<string, RelayFailure>([
  ["gate_off", "gate-off"],
  ["proof_refused", "proof-refused"],
  ["challenge_expired", "challenge-expired"],
  ["challenge_used", "challenge-used"],
]);

/** The `error` the relay names in a refusal's JSON body; null without one. */
function serverError(platform: RelayPlatform, answer: ClientAnswer | null): string | null {
  if (!answer) return null;
  try {
    const body: unknown = JSON.parse(platform.utf8Decode(answer.body));
    const error = typeof body === "object" && body !== null ? (body as { error?: unknown }).error : null;
    return typeof error === "string" ? error : null;
  } catch {
    return null;
  }
}

/** A proof this device couldn't give, by the kind of the gate it tried (null: none known). */
function proofFailure(gate: string | null): RelayFailure {
  if (gate === APP_ATTEST_KIND) return "attest";
  return gate === OPEN_KIND ? "work" : "other-attest";
}

/** `failure` as the app names it; `gate`: the kind of the gate whose proof this device couldn't give (`tracedGates`). */
export function relayFailureOf(platform: RelayPlatform, failure: SetupFailed, gate: string | null): RelayFailure {
  switch (failure.reason) {
    case "gate-unsupported":
      return "unsupported";
    case "gate-failed":
      return proofFailure(gate);
    case "proof":
      return GATE_ERRORS.get(serverError(platform, failure.answer) ?? "") ?? "proof";
    case "new-devices":
      return serverError(platform, failure.answer) === "open_full" ? "open-full" : "new-devices";
    default:
      return failure.reason;
  }
}

/**
 * The gates a space is started through, each noting its kind when this device can't give its proof (`gate-failed` never moves on
 * to the fallback, so the last one noted is the one that failed the step).
 */
export function tracedGates(
  gate: CreationGate,
  fallback?: CreationGate,
): { gate: CreationGate; fallback?: CreationGate; failed(): string | null } {
  let failed: string | null = null;
  const traced = (one: CreationGate): CreationGate => ({
    kind: one.kind,
    async prove(clientData, terms) {
      const proof = await one.prove(clientData, terms);
      if (proof.kind === "failed") failed = one.kind;
      return proof;
    },
  });
  return { gate: traced(gate), ...(fallback ? { fallback: traced(fallback) } : {}), failed: () => failed };
}
