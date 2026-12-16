import { describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createHostContact, INITIAL_LOGIN_STATE, type LoginState } from "@studium-autopilot/uni";
import { createThrottles, createUniAccess } from "./uniAccess";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

/** Work on ILIAS and Alma at once with a password the university rejects; counts how often the password left the Keychain. */
function rejectedOnBoth() {
  let state: LoginState = INITIAL_LOGIN_STATE;
  const reads: string[] = [];
  let firstRead: () => void = () => undefined;
  const read = new Promise<void>((resolve) => (firstRead = resolve));
  const access = createUniAccess({
    // The fake university rejects every user name but "demo", as the real one rejects a wrong password.
    transport: createDemoTransport({ clock: MONDAY }),
    throttles: createThrottles(MONDAY, async () => undefined, true),
    clock: MONDAY,
    userAgent: "test",
    userName: "zxabc01",
    readPassword: async () => {
      reads.push("password");
      firstRead();
      return "typo";
    },
    loginStore: { load: async () => state, save: async (next) => void (state = next) },
    renewalStore: { lastRenewal: async () => null, setLastRenewal: async () => undefined },
    trigger: "background",
    probe: { websiteAnswers: async () => false },
    contact: createHostContact({ clock: MONDAY }),
  });
  return { access, reads, read };
}

describe("ILIAS and Alma logins at once", () => {
  it("send a rejected password once, Alma's login first", async () => {
    const { access, reads } = rejectedOnBoth();
    const [alma, ilias] = await Promise.all([access.alma.enrollments(), access.client.memberships()]);
    expect([alma.kind, ilias.kind]).toEqual(["login-failed", "login-failed"]);
    expect(reads).toEqual(["password"]);
  });

  it("send a rejected password once, ILIAS's login first", async () => {
    const { access, reads, read } = rejectedOnBoth();
    const ilias = access.client.memberships();
    // ILIAS's login has read the password and waits for the IdP's answer when Alma's begins.
    await read;
    const alma = access.alma.enrollments();
    expect([(await ilias).kind, (await alma).kind]).toEqual(["login-failed", "login-failed"]);
    expect(reads).toEqual(["password"]);
  });
});
