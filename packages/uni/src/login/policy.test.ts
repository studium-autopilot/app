import { describe, expect, it } from "vitest";
import { fakeSession, html } from "../http/fakeTransport";
import { attemptLogin, verifyCredentials, type LoginStateStore } from "./attempt";
import { INITIAL_LOGIN_STATE, UNCLEAR_PAUSE_MS, decideAttempt, recordOutcome, type LoginState } from "./policy";
import type { Login, LoginOutcome } from "./types";

const NOW = 1_000_000_000;
const HOUR = 3_600_000;
const state = (change: Partial<LoginState> = {}, ilias: Partial<LoginState["services"]["ilias"]> = {}): LoginState => ({
  ...INITIAL_LOGIN_STATE,
  ...change,
  services: { ...INITIAL_LOGIN_STATE.services, ilias: { ...INITIAL_LOGIN_STATE.services.ilias, ...ilias } },
});

describe("login policy", () => {
  it("locks all services after a rejection, pauses 24 h per service after unclear, and waits on consent", () => {
    const rejected = recordOutcome(INITIAL_LOGIN_STATE, "alma", { kind: "rejected" }, NOW);
    expect(rejected.rejectedAt).toBe(NOW);
    expect(decideAttempt(rejected, "ilias", "user", NOW)).toEqual({ allowed: false, reason: "rejected" });
    expect(decideAttempt(rejected, "alma", "background", NOW)).toEqual({ allowed: false, reason: "rejected" });
    expect(decideAttempt(rejected, "mail", "user", NOW)).toEqual({ allowed: false, reason: "rejected" });

    const unclear: LoginOutcome = { kind: "unclear", passwordSent: true, step: "password", trace: "-" };
    const paused = recordOutcome(INITIAL_LOGIN_STATE, "ilias", unclear, NOW);
    expect(paused.services.ilias.pausedUntil).toBe(NOW + UNCLEAR_PAUSE_MS);
    expect(decideAttempt(paused, "ilias", "background", NOW)).toEqual({ allowed: false, reason: "paused" });
    expect(decideAttempt(paused, "ilias", "user", NOW)).toEqual({ allowed: true });
    expect(decideAttempt(paused, "alma", "background", NOW)).toEqual({ allowed: true });
    expect(decideAttempt(paused, "ilias", "background", NOW + UNCLEAR_PAUSE_MS + 1)).toEqual({ allowed: true });

    const consent = recordOutcome(INITIAL_LOGIN_STATE, "ilias", { kind: "interactive", reason: "consent" }, NOW);
    expect(decideAttempt(consent, "ilias", "background", NOW)).toEqual({ allowed: false, reason: "interactive" });
    expect(decideAttempt(consent, "ilias", "user", NOW)).toEqual({ allowed: true });

    // Network/VPN unavailability neither locks nor pauses.
    const vpn: LoginOutcome = {
      kind: "unavailable",
      passwordSent: false,
      step: "start",
      status: null,
      error: "vpn-required",
      trace: "-",
    };
    expect(recordOutcome(INITIAL_LOGIN_STATE, "ilias", vpn, NOW)).toEqual(INITIAL_LOGIN_STATE);
  });

  it("refuses locked logins without calling login, and verifyCredentials resets state and clears cookies", async () => {
    const mem = (initial: LoginState = INITIAL_LOGIN_STATE): LoginStateStore & { value: LoginState } => {
      const store = {
        value: initial,
        load: async () => store.value,
        save: async (next: LoginState) => {
          store.value = next;
        },
      };
      return store;
    };
    let calls = 0;
    const login = (outcome: LoginOutcome): Login => ({ service: "ilias", logIn: async () => (calls++, outcome) });
    const clock = { now: () => NOW };
    const { session, transport } = fakeSession(() => html(""));

    const locked = mem(state({ rejectedAt: NOW - HOUR }));
    expect(
      await attemptLogin({
        login: login({ kind: "ok", passwordSent: true }),
        session,
        store: locked,
        clock,
        trigger: "background",
      }),
    ).toEqual({ kind: "refused", reason: "rejected" });
    expect(calls).toBe(0);

    const verified = await verifyCredentials({
      login: login({ kind: "ok", passwordSent: true }),
      session,
      store: locked,
      clock,
    });
    expect([verified.kind, transport.cleared, locked.value]).toEqual(["done", 1, INITIAL_LOGIN_STATE]);
  });
});
