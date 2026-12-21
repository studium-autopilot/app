/**
 * The login contract. A `Login` brings a session of its service into a logged-in state and reports what happened as data;
 * `attemptLogin` decides through the policy table whether it may run at all.
 *
 * Today there are the password flows (Shibboleth for ILIAS, Alma's own form). A WebView login (for MFA, where the app never
 * sees the password) would fit the same interface; it can't run in a background task, so it would bring a refusal for
 * background attempts with it.
 */
import type { ServiceId } from "../config";
import type { UniErrorKind } from "../errors";
import type { AbortSignalLike } from "../http/transport";
import type { Session } from "../http/session";

export interface Credentials {
  username: string;
  /**
   * Reads the password from the secure store. Called right before the form POST and nowhere else, so the password is in
   * memory only for that request. Null or "" means there is none: no POST is sent.
   */
  readPassword(): Promise<string | null>;
}

export type InteractiveReason = "consent" | "mfa";

/** Where the flow was when it stopped: for bug reports and the canary, together with the value-free trace. */
export type LoginStep = "start" | "password" | "saml" | "check";

export type LoginOutcome =
  /** Logged in. `passwordSent`: the password went out and was accepted; false when an existing session sufficed. */
  | { kind: "ok"; passwordSent: boolean }
  /** The university definitely rejected username or password. */
  | { kind: "rejected" }
  /** No username or no password on this device; nothing was sent. */
  | { kind: "missing-credentials" }
  /** Consent or a second factor is needed; the app never answers these itself. */
  | { kind: "interactive"; reason: InteractiveReason }
  /** A page the flow doesn't know, or a redirect to a foreign host. */
  | { kind: "unclear"; passwordSent: boolean; step: LoginStep; trace: string }
  /** Network error or server error; nothing about the credentials is known. */
  | {
      kind: "unavailable";
      passwordSent: boolean;
      step: LoginStep;
      status: number | null;
      error: UniErrorKind | null;
      trace: string;
    };

export interface Login {
  readonly service: ServiceId;
  logIn(session: Session, signal: AbortSignalLike | null): Promise<LoginOutcome>;
}

/** Collects "step status kind" entries for unclear outcomes: never URLs, titles, values, cookies or the username. */
export interface LoginTrace {
  add(step: LoginStep, status: number, kind: string): void;
  toString(): string;
}

export function createLoginTrace(): LoginTrace {
  const entries: string[] = [];
  return {
    add: (step, status, kind) => {
      entries.push(`${step} ${status} ${kind}`);
    },
    toString: () => entries.join(" > ") || "-",
  };
}
