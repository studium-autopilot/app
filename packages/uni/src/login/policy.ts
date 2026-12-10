/**
 * The one login policy: when an attempt may run, and what each outcome changes. State is per device (stored by the app, never
 * synced), so a rejection on one device doesn't stop the others; each stops at its own first rejection.
 *
 * Why these rules:
 * - A definite rejection locks the stored password for every service: retrying a wrong password counts towards the
 *   university's lockout. Only entering credentials again unlocks.
 * - An unclear result pauses background attempts of that service for 24 h: the flow met a page it doesn't know (a changed
 *   rejection page reads like that too), and repeating it on every refresh could lock the account. A tap may still try.
 * - Consent and MFA are never answered automatically; background attempts wait until a tap logs in.
 *
 * Alma needs no rule of its own: the app stores a password only after ILIAS accepted it (`verifyCredentials`). Mail (IMAP and
 * SMTP) is one more service under the same rules (docs/mail.md).
 *
 * A state stored before a service existed has no entry for it; that service reads as fresh.
 */
import type { ServiceId } from "../config";
import type { InteractiveReason, LoginOutcome } from "./types";

export const UNCLEAR_PAUSE_MS = 24 * 60 * 60 * 1000;

export interface ServiceLoginState {
  pausedUntil: number | null;
  interactive: InteractiveReason | null;
}

export interface LoginState {
  /** When the university definitely rejected the stored password on this device. */
  rejectedAt: number | null;
  services: Readonly<Record<ServiceId, ServiceLoginState>>;
}

/** "user": a tap; "background": the refresh at app start and the background task. */
export type Trigger = "user" | "background";

export type RefusalReason = "rejected" | "interactive" | "paused";

export type AttemptDecision = { allowed: true } | { allowed: false; reason: RefusalReason };

const FRESH_SERVICE: ServiceLoginState = { pausedUntil: null, interactive: null };

export const INITIAL_LOGIN_STATE: LoginState = {
  rejectedAt: null,
  services: { ilias: FRESH_SERVICE, alma: FRESH_SERVICE, mail: FRESH_SERVICE },
};

/** The service's entry; stored states from before the service existed have none (the type can't say so). */
const serviceState = (state: LoginState, service: ServiceId): ServiceLoginState =>
  (state.services as Partial<Record<ServiceId, ServiceLoginState>>)[service] ?? FRESH_SERVICE;

export function decideAttempt(state: LoginState, service: ServiceId, trigger: Trigger, now: number): AttemptDecision {
  if (state.rejectedAt !== null) return { allowed: false, reason: "rejected" };
  if (trigger === "user") return { allowed: true };
  const { interactive, pausedUntil } = serviceState(state, service);
  if (interactive !== null) return { allowed: false, reason: "interactive" };
  if ((pausedUntil ?? 0) > now) return { allowed: false, reason: "paused" };
  return { allowed: true };
}

const withService = (state: LoginState, service: ServiceId, change: Partial<ServiceLoginState>): LoginState => ({
  ...state,
  services: { ...state.services, [service]: { ...serviceState(state, service), ...change } },
});

export function recordOutcome(state: LoginState, service: ServiceId, outcome: LoginOutcome, now: number): LoginState {
  switch (outcome.kind) {
    case "ok":
      return withService(state, service, FRESH_SERVICE);
    case "rejected":
      return { ...state, rejectedAt: now };
    case "interactive":
      return withService(state, service, { interactive: outcome.reason });
    case "unclear":
      return withService(state, service, { pausedUntil: now + UNCLEAR_PAUSE_MS });
    case "missing-credentials":
    case "unavailable":
      return state;
  }
}
