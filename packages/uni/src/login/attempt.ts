/** Runs a login through the policy: refuse, or log in and record the outcome in the device's login state. */
import type { Clock } from "@studium-autopilot/core";
import type { ServiceId } from "../config";
import type { AbortSignalLike } from "../http/transport";
import type { Session } from "../http/session";
import {
  INITIAL_LOGIN_STATE,
  decideAttempt,
  recordOutcome,
  type LoginState,
  type RefusalReason,
  type Trigger,
} from "./policy";
import type { Login, LoginOutcome } from "./types";

/** Device-local storage of the login state (the app keeps it next to the credentials; never synced). */
export interface LoginStateStore {
  load(): Promise<LoginState>;
  save(state: LoginState): Promise<void>;
}

export type LoginAttempt = { kind: "refused"; reason: RefusalReason } | { kind: "done"; outcome: LoginOutcome };

/** A read that needed a login which didn't happen: refused by the policy, or the login's outcome. */
export interface LoginFailed {
  kind: "login-failed";
  attempt: LoginAttempt;
}

export interface AttemptDeps {
  login: Login;
  /** A session of the login's service. */
  session: Session;
  store: LoginStateStore;
  clock: Clock;
  trigger: Trigger;
  signal?: AbortSignalLike | null;
}

export async function attemptLogin(deps: AttemptDeps): Promise<LoginAttempt> {
  if (deps.login.service !== deps.session.service)
    throw new Error("attemptLogin: login and session belong to different services");
  return attemptWithPolicy({ ...deps, service: deps.login.service }, () =>
    deps.login.logIn(deps.session, deps.signal ?? null),
  );
}

export interface PolicyDeps {
  service: ServiceId;
  store: LoginStateStore;
  clock: Clock;
  trigger: Trigger;
}

/** The policy around any login: refuse without calling `logIn`, or call it and record its outcome. Mail logins use it directly. */
export async function attemptWithPolicy(deps: PolicyDeps, logIn: () => Promise<LoginOutcome>): Promise<LoginAttempt> {
  const state = await deps.store.load();
  const decision = decideAttempt(state, deps.service, deps.trigger, deps.clock.now());
  if (!decision.allowed) return { kind: "refused", reason: decision.reason };
  const outcome = await logIn();
  const latest = await deps.store.load();
  await deps.store.save(recordOutcome(latest, deps.service, outcome, deps.clock.now()));
  return { kind: "done", outcome };
}

/**
 * The verifying login after the user entered credentials (ILIAS): the state starts over and the session's cookies are cleared
 * first, so an old IdP session can't stand in for the password. Only an "ok" with `passwordSent` verifies the password; the app
 * stores credentials only then, which is also what keeps an unchecked password away from Alma.
 */
export async function verifyCredentials(deps: Omit<AttemptDeps, "trigger">): Promise<LoginAttempt> {
  await deps.store.save(INITIAL_LOGIN_STATE);
  await deps.session.clearCookies();
  return attemptLogin({ ...deps, trigger: "user" });
}

/** True when the attempt ended logged in. */
export function loggedIn(attempt: LoginAttempt): boolean {
  return attempt.kind === "done" && attempt.outcome.kind === "ok";
}
