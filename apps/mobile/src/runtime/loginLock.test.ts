import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../state/connections";
import { loginLock } from "./loginLock";

type Login = ConnectionsSnapshot["uniLogin"];
const stored = (state: Login["state"], interactive: Login["interactive"] = null): Login => ({
  state,
  stored: true,
  userName: "zxabc01",
  pausedUntil: null,
  interactive,
});

describe("loginLock", () => {
  it("locks without a stored login, also while the first one is checked", () => {
    expect(loginLock({ state: "none", stored: false, userName: null, pausedUntil: null, interactive: null })).toBe(
      "none",
    );
    expect(loginLock({ state: "checking", stored: false, userName: null, pausedUntil: null, interactive: null })).toBe(
      "none",
    );
  });

  it("says when the university refused the stored login", () => {
    expect(loginLock(stored("rejected"))).toBe("refused");
  });

  it("keeps the data on screen while the stored login works, is checked, paused or waits for the browser", () => {
    for (const login of [
      stored("verified"),
      stored("checking"),
      stored("paused"),
      stored("interactive", "consent"),
      stored("interactive", "mfa"),
    ])
      expect(loginLock(login)).toBeNull();
  });
});
