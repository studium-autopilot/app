import { describe, expect, it } from "vitest";
import { fakeSession, html } from "../http/fakeTransport";
import { attemptLogin, verifyCredentials, type LoginStateStore } from "./attempt";
import {
  INITIAL_LOGIN_STATE,
  UNCLEAR_PAUSE_MS,
  decideAttempt,
  recordOutcome,
  type AttemptDecision,
  type LoginState,
  type Trigger,
} from "./policy";
import type { Login, LoginOutcome } from "./types";

const NOW = 1_000_000_000;
const HOUR = 3_600_000;
const state = (change: Partial<LoginState> = {}, ilias: Partial<LoginState["services"]["ilias"]> = {}): LoginState => ({
  ...INITIAL_LOGIN_STATE,
  ...change,
  services: { ...INITIAL_LOGIN_STATE.services, ilias: { ...INITIAL_LOGIN_STATE.services.ilias, ...ilias } },
});
const paused = state({}, { pausedUntil: NOW + HOUR });

describe("decideAttempt", () => {
  const allowed: AttemptDecision = { allowed: true };
  const refused = (reason: string): AttemptDecision => ({ allowed: false, reason } as AttemptDecision);
  const rows: [string, LoginState, "ilias" | "alma", Trigger, AttemptDecision][] = [
    ["fresh, background", INITIAL_LOGIN_STATE, "ilias", "background", allowed],
    ["fresh Alma, background", INITIAL_LOGIN_STATE, "alma", "background", allowed],
    ["rejected, background", state({ rejectedAt: NOW - HOUR }), "ilias", "background", refused("rejected")],
    ["rejected, user", state({ rejectedAt: NOW - HOUR }), "ilias", "user", refused("rejected")],
    ["a rejection locks Alma too", state({ rejectedAt: NOW - HOUR }), "alma", "user", refused("rejected")],
    ["consent pending, background", state({}, { interactive: "consent" }), "ilias", "background", refused("interactive")],
    ["consent pending, user retries", state({}, { interactive: "consent" }), "ilias", "user", allowed],
    ["paused, background", paused, "ilias", "background", refused("paused")],
    ["paused, user retries", paused, "ilias", "user", allowed],
    ["pause over", state({}, { pausedUntil: NOW - 1 }), "ilias", "background", allowed],
    ["pause is per service", paused, "alma", "background", allowed],
  ];
  it.each(rows)("%s", (_label, current, service, trigger, expected) => {
    expect(decideAttempt(current, service, trigger, NOW)).toEqual(expected);
  });
});

describe("recordOutcome", () => {
  const unclear: LoginOutcome = { kind: "unclear", passwordSent: true, step: "password", trace: "-" };
  const unavailable: LoginOutcome = { kind: "unavailable", passwordSent: false, step: "start", status: 503, error: null, trace: "-" };
  // Outside the university network without eduVPN: ILIAS or Alma never answered, the website did.
  const closed: LoginOutcome = { kind: "unavailable", passwordSent: false, step: "start", status: null, error: "vpn-required", trace: "-" };
  const closedAfterPassword: LoginOutcome = { ...closed, passwordSent: true, step: "saml" };
  const rows: [string, LoginState, "ilias" | "alma", LoginOutcome, LoginState][] = [
    ["ok on a fresh state changes nothing", INITIAL_LOGIN_STATE, "ilias", { kind: "ok", passwordSent: true }, INITIAL_LOGIN_STATE],
    ["ok clears pause and interactive", state({}, { pausedUntil: NOW + HOUR, interactive: "mfa" }), "ilias", { kind: "ok", passwordSent: false },
      INITIAL_LOGIN_STATE],
    ["ok of another service leaves the pause", paused, "alma", { kind: "ok", passwordSent: true }, paused],
    ["rejection locks", INITIAL_LOGIN_STATE, "alma", { kind: "rejected" }, state({ rejectedAt: NOW })],
    ["missing credentials change nothing", paused, "ilias", { kind: "missing-credentials" }, paused],
    ["consent waits for the user", INITIAL_LOGIN_STATE, "ilias", { kind: "interactive", reason: "consent" }, state({}, { interactive: "consent" })],
    ["unclear pauses 24 h", INITIAL_LOGIN_STATE, "ilias", unclear, state({}, { pausedUntil: NOW + UNCLEAR_PAUSE_MS })],
    ["unavailable changes nothing", paused, "ilias", unavailable, paused],
    ["a closed university network neither locks nor pauses ILIAS", INITIAL_LOGIN_STATE, "ilias", closed, INITIAL_LOGIN_STATE],
    ["nor Alma", INITIAL_LOGIN_STATE, "alma", closed, INITIAL_LOGIN_STATE],
    ["nor after the IdP took the password", INITIAL_LOGIN_STATE, "ilias", closedAfterPassword, INITIAL_LOGIN_STATE],
    ["and leaves an existing pause as it is", paused, "ilias", closed, paused],
  ];
  it.each(rows)("%s", (_label, current, service, outcome, expected) => {
    expect(recordOutcome(current, service, outcome, NOW)).toEqual(expected);
  });
});

describe("a state stored before mail existed", () => {
  const stored = { rejectedAt: null, services: { ilias: INITIAL_LOGIN_STATE.services.ilias, alma: paused.services.alma } } as LoginState;
  const unclear: LoginOutcome = { kind: "unclear", passwordSent: true, step: "password", trace: "-" };

  it("reads mail as fresh, and a rejection still locks it", () => {
    expect(decideAttempt(stored, "mail", "background", NOW)).toEqual({ allowed: true });
    expect(decideAttempt({ ...stored, rejectedAt: NOW - HOUR }, "mail", "user", NOW)).toEqual({ allowed: false, reason: "rejected" });
  });

  it("gets a mail entry from the first outcome that changes one", () => {
    const next = recordOutcome(stored, "mail", unclear, NOW);
    expect(next.services.mail).toEqual({ pausedUntil: NOW + UNCLEAR_PAUSE_MS, interactive: null });
    expect(next.services.ilias).toEqual(stored.services.ilias);
    expect(decideAttempt(next, "mail", "background", NOW)).toEqual({ allowed: false, reason: "paused" });
    expect(recordOutcome(stored, "mail", { kind: "ok", passwordSent: true }, NOW).services.mail).toEqual(INITIAL_LOGIN_STATE.services.mail);
  });
});

describe("attemptLogin and verifyCredentials", () => {
  function memoryStore(initial: LoginState = INITIAL_LOGIN_STATE): LoginStateStore & { value: LoginState } {
    const store = { value: initial, load: async () => store.value, save: async (next: LoginState) => { store.value = next; } };
    return store;
  }
  const fixedLogin = (outcome: LoginOutcome, calls: { n: number }): Login => ({
    service: "ilias",
    logIn: async () => {
      calls.n++;
      return outcome;
    },
  });
  const clock = { now: () => NOW };

  it("refuses without calling the login and records outcomes", async () => {
    const { session } = fakeSession(() => html(""));
    const calls = { n: 0 };
    const locked = memoryStore(state({ rejectedAt: NOW - HOUR }));
    expect(await attemptLogin({ login: fixedLogin({ kind: "ok", passwordSent: true }, calls), session, store: locked, clock, trigger: "background" }))
      .toEqual({ kind: "refused", reason: "rejected" });
    expect(calls.n).toBe(0);
    const store = memoryStore();
    const attempt = await attemptLogin({ login: fixedLogin({ kind: "rejected" }, calls), session, store, clock, trigger: "background" });
    expect([attempt, store.value.rejectedAt, calls.n]).toEqual([{ kind: "done", outcome: { kind: "rejected" } }, NOW, 1]);
  });

  it("verifies new credentials from a clean start: state reset, cookies cleared, then the login", async () => {
    const { session, transport } = fakeSession(() => html(""));
    const store = memoryStore(state({ rejectedAt: NOW - HOUR }, { pausedUntil: NOW + HOUR }));
    const calls = { n: 0 };
    const attempt = await verifyCredentials({ login: fixedLogin({ kind: "ok", passwordSent: true }, calls), session, store, clock });
    expect(attempt).toEqual({ kind: "done", outcome: { kind: "ok", passwordSent: true } });
    expect([transport.cleared, store.value]).toEqual([1, INITIAL_LOGIN_STATE]);
  });

  it("refuses a login for another service's session", async () => {
    const { session } = fakeSession(() => html(""), "alma");
    const login = fixedLogin({ kind: "ok", passwordSent: true }, { n: 0 });
    await expect(attemptLogin({ login, session, store: memoryStore(), clock, trigger: "user" })).rejects.toThrow(/different services/);
  });
});
