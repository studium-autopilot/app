import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import {
  ILIAS_SESSION_SECRET,
  createCookieJar,
  createFetchTransport,
  createKeptSession,
  hostOf,
  type LoginAttempt,
  type SessionStore,
  type Transport,
} from "@studium-autopilot/uni";
import { openNodeDb } from "../data/testing/nodeDb";
import { memorySecretStore, type SecretStore } from "../native/credentials";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { until } from "../state/testing/until";
import { outcomeOf } from "./login";
import { createTestEnvironment } from "./testing/nodeDeps";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("connecting the uni login", () => {
  it("leaves the stored login alone when new credentials are rejected", async () => {
    const env = createTestEnvironment();
    // An installed app: its database exists, or the store would take the Keychain entries for an earlier install's.
    await createAppStore({ ...env.deps(MONDAY), autoRefresh: false }).close();
    await env.secrets.set("uni.username", "zxabc01");
    await env.secrets.set("uni.password", "still-works");
    // The fake university's IdP rejects every user name but "demo", as the real one rejects a wrong password.
    const store = createAppStore({ ...env.deps(MONDAY), transport: createDemoTransport({ clock: MONDAY }) });
    stores.push(store);
    expect(await store.actions.account.saveUniLogin("zxabc02", "typo")).toBe("rejected");
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "verified", userName: "zxabc01" });
    expect([await env.secrets.get("uni.username"), await env.secrets.get("uni.password")]).toEqual([
      "zxabc01",
      "still-works",
    ]);
  });

  it("shows a pause as over once its time has passed, with nothing else changed", async () => {
    const env = createTestEnvironment();
    let now = MONDAY.now();
    const clock = { now: () => now };
    await createAppStore({ ...env.deps(clock), autoRefresh: false }).close();
    await env.secrets.set("uni.username", "zxabc01");
    await env.secrets.set("uni.password", "still-works");
    const db = openNodeDb(env.dbPath);
    const fresh = { pausedUntil: null, interactive: null };
    const paused = {
      rejectedAt: null,
      services: { ilias: { ...fresh, pausedUntil: now + 3_600_000 }, alma: fresh, mail: fresh },
    };
    await db.run("INSERT OR REPLACE INTO device_value (key, value) VALUES ('loginState', ?)", [JSON.stringify(paused)]);
    await db.close();
    const store = createAppStore({ ...env.deps(clock), autoRefresh: false });
    stores.push(store);
    await store.ready;
    expect(store.getSnapshot().connections.uniLogin.state).toBe("paused");
    now += 2 * 3_600_000;
    await store.foreground();
    expect(store.getSnapshot().connections.uniLogin.state).toBe("verified");
  });
});

describe("a sign-in or sign-out while another sign-in still runs", () => {
  /** The fake university, which takes the accounts "zxabc0…"; Alma holds one answer back for a while: before or after its login. */
  async function heldInAlma(holds: "before its login" | "after its login") {
    const university = createDemoTransport({ clock: MONDAY });
    const logins: string[] = [];
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let asked = false;
    const transport: Transport = {
      async text(request) {
        const form = new URLSearchParams(request.body ?? "");
        const login = form.has("asdf")
          ? ["asdf", "fdsa"]
          : form.has("j_username")
            ? ["j_username", "j_password"]
            : null;
        if (login) logins.push(login.map((name) => form.get(name)).join(" "));
        const loggedIn = logins.length > 1 && !login;
        if (hostOf(request.url) === "alma.uni-tuebingen.de" && !asked && loggedIn === (holds === "after its login")) {
          asked = true;
          await held;
        }
        return university.text({
          ...request,
          body: request.body?.replace(/\b(j_username|asdf)=zxabc0\d/, "$1=demo") ?? null,
        });
      },
      download: (request) => university.download(request),
      clearCookies: (hosts) => university.clearCookies(hosts),
    };
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps(MONDAY), transport, autoRefresh: false });
    stores.push(store);
    await store.ready;
    const first = store.actions.account.saveUniLogin("zxabc01", "first");
    await until(() => expect(asked).toBe(true));
    /** Long enough for what was asked for next to be through, were it not waiting. */
    const goOn = () => setTimeout(release, 1500);
    return { account: store.actions.account, store, env, first, goOn, logins };
  }

  it("never sends the second account's password under the first one's name", async () => {
    const { account, store, first, goOn, logins } = await heldInAlma("before its login");
    const second = account.saveUniLogin("zxabc02", "second");
    goOn();
    expect([await first, await second]).toEqual(["verified", "verified"]);
    expect(new Set(logins)).toEqual(new Set(["zxabc01 first", "zxabc02 second"]));
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "verified", userName: "zxabc02" });
  });

  it("leaves nothing of the login behind after a sign-out", async () => {
    const { account, store, env, first, goOn } = await heldInAlma("after its login");
    const out = account.removeUniLogin();
    goOn();
    await Promise.all([first, out]);
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "none", userName: null });
    for (const name of ["uni.username", "uni.password", "feed.ilias-calendar", "feed.alma-timetable"])
      expect(await env.secrets.get(name), name).toBeNull();
  });
});

describe("the ILIAS session kept across starts", () => {
  const SESSION = JSON.stringify([{ name: "PHPSESSID", value: "kept", path: "/", expiresAt: null, secure: true }]);

  /** The device's transport off the network, over the environment's Keychain. */
  function deviceTransport(store: SessionStore): Transport {
    const jar = createCookieJar();
    return createFetchTransport({
      fetch: async () => Promise.reject(new TypeError("Network request failed")),
      jar,
      kept: createKeptSession({ jar, store, clock: MONDAY }),
      clock: MONDAY,
      openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    });
  }

  it("goes when the student signs out, also offline", async () => {
    const env = createTestEnvironment();
    await createAppStore({ ...env.deps(MONDAY), autoRefresh: false }).close();
    await env.secrets.set("uni.username", "zxabc01");
    await env.secrets.set("uni.password", "still-works");
    await env.secrets.set(ILIAS_SESSION_SECRET, SESSION);
    const store = createAppStore({ ...env.deps(MONDAY), transport: deviceTransport(env.secrets), autoRefresh: false });
    stores.push(store);
    await store.ready;
    expect(await env.secrets.get(ILIAS_SESSION_SECRET)).toBe(SESSION);
    await store.actions.account.removeUniLogin();
    expect(await env.secrets.get(ILIAS_SESSION_SECRET)).toBeNull();
  });

  it("goes with everything else when the student leaves the demo", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps(MONDAY), transport: deviceTransport(env.secrets), autoRefresh: false });
    stores.push(store);
    await store.actions.account.saveUniLogin("demo", "x");
    await env.secrets.set(ILIAS_SESSION_SECRET, SESSION);
    await store.actions.account.removeUniLogin();
    expect(store.getSnapshot().demo).toBe(false);
    expect(await env.secrets.get(ILIAS_SESSION_SECRET)).toBeNull();
  });

  /** A Keychain that refuses to delete `key` while `state.refuses`. */
  function stubborn(key: string) {
    const state = { refuses: false };
    const store = memorySecretStore();
    const secrets: SecretStore = {
      ...store,
      delete: async (name) => {
        if (state.refuses && name === key) throw new Error("locked");
        await store.delete(name);
      },
    };
    return { state, secrets };
  }

  it.each([ILIAS_SESSION_SECRET, "uni.password"])(
    "takes the account's documents along even when %s can't be deleted, and still says so",
    async (key) => {
      const { state, secrets } = stubborn(key);
      const env = createTestEnvironment({ secrets });
      const live = deviceTransport(secrets);
      const store = createAppStore({ ...env.deps(MONDAY), transport: live, autoRefresh: false });
      stores.push(store);
      await store.ready;
      await secrets.set("uni.username", "zxabc01");
      await secrets.set("uni.password", "still-works");
      await store.close();
      stores.pop();
      const db = openNodeDb(env.dbPath);
      await db.run("INSERT OR REPLACE INTO device_value (key, value) VALUES ('lastSuccessAt', '5')");
      await db.close();
      const signedIn = createAppStore({ ...env.deps(MONDAY), transport: live, autoRefresh: false });
      stores.push(signedIn);
      await signedIn.ready;
      expect(signedIn.getSnapshot().connections.refresh.lastSuccessAt).toBe(5);
      state.refuses = true;
      await expect(signedIn.actions.account.removeUniLogin()).rejects.toThrow("locked");
      expect(signedIn.getSnapshot().connections.uniLogin.userName).toBeNull();
      expect(signedIn.getSnapshot().connections.refresh.lastSuccessAt).toBeNull();
    },
  );

  it("is tried again at the next start when a new install couldn't delete an earlier one's, and holds up nothing else", async () => {
    const { state, secrets } = stubborn(ILIAS_SESSION_SECRET);
    const env = createTestEnvironment({ secrets });
    await secrets.set(ILIAS_SESSION_SECRET, SESSION);
    await secrets.set("mirror.password", "earlier");
    state.refuses = true;
    const first = createAppStore({ ...env.deps(MONDAY), transport: deviceTransport(secrets), autoRefresh: false });
    await expect(first.ready).rejects.toThrow("locked");
    await first.close().catch(() => undefined);
    expect(await secrets.get("mirror.password")).toBeNull();

    state.refuses = false;
    const second = createAppStore({ ...env.deps(MONDAY), transport: deviceTransport(secrets), autoRefresh: false });
    await second.ready;
    await second.close();
    expect(await secrets.get(ILIAS_SESSION_SECRET)).toBeNull();
    // Only until it worked once: what this install stores stays.
    await secrets.set("mirror.password", "mine");
    const third = createAppStore({ ...env.deps(MONDAY), transport: deviceTransport(secrets), autoRefresh: false });
    stores.push(third);
    await third.ready;
    expect(await secrets.get("mirror.password")).toBe("mine");
  });

  it("goes when a new install finds an earlier one's: iOS keeps the Keychain of a deleted app", async () => {
    const env = createTestEnvironment();
    await env.secrets.set(ILIAS_SESSION_SECRET, SESSION);
    const store = createAppStore({ ...env.deps(MONDAY), transport: deviceTransport(env.secrets), autoRefresh: false });
    stores.push(store);
    await store.ready;
    expect(await env.secrets.get(ILIAS_SESSION_SECRET)).toBeNull();
  });
});

describe("the result of a new Uni-Login", () => {
  const done = (outcome: Extract<LoginAttempt, { kind: "done" }>["outcome"]): LoginAttempt => ({
    kind: "done",
    outcome,
  });
  const unavailable = (status: number | null, error: "network" | "timeout" | "vpn-required" | null) =>
    done({ kind: "unavailable", passwordSent: true, step: "password", status, error, trace: "" });

  it("names each answer of the university", () => {
    expect(outcomeOf(done({ kind: "ok", passwordSent: true }))).toBe("verified");
    expect(outcomeOf(done({ kind: "rejected" }))).toBe("rejected");
    expect(outcomeOf(done({ kind: "unclear", passwordSent: true, step: "saml", trace: "" }))).toBe("unclear");
    expect(outcomeOf(done({ kind: "interactive", reason: "consent" }))).toBe("consent");
    expect(outcomeOf(done({ kind: "interactive", reason: "mfa" }))).toBe("mfa");
  });

  it("says offline only when no answer came; an error status means ILIAS or the IdP is down", () => {
    expect(outcomeOf(unavailable(null, "network"))).toBe("offline");
    expect(outcomeOf(unavailable(null, "timeout"))).toBe("offline");
    expect(outcomeOf(unavailable(503, null))).toBe("down");
    expect(outcomeOf(unavailable(429, null))).toBe("down");
  });

  it("says eduVPN when ILIAS never answered while the university's website did", () => {
    expect(outcomeOf(unavailable(null, "vpn-required"))).toBe("vpn-required");
  });

  it("doesn't call a login without credentials rejected", async () => {
    expect(outcomeOf(done({ kind: "missing-credentials" }))).toBe("incomplete");
    const env = createTestEnvironment();
    const store = createAppStore({
      ...env.deps(MONDAY),
      transport: createDemoTransport({ clock: MONDAY }),
      autoRefresh: false,
    });
    stores.push(store);
    expect(await store.actions.account.saveUniLogin("zxabc01", "")).toBe("incomplete");
    expect(await store.actions.account.saveUniLogin("  ", "secret")).toBe("incomplete");
  });

  it("doesn't count a login an existing session let through as checked", () => {
    expect(outcomeOf(done({ kind: "ok", passwordSent: false }))).toBe("unclear");
  });
});

describe("a refresh around a sign-in", () => {
  /** Signed in as "zxabc01" by an earlier version; the fake university notes each login it gets and calls `before` on each request. */
  async function signedInBefore(
    before: (login: string | null, env: ReturnType<typeof createTestEnvironment>) => unknown,
  ) {
    const university = createDemoTransport({ clock: MONDAY });
    const logins: string[] = [];
    const env = createTestEnvironment();
    const transport: Transport = {
      async text(request) {
        const form = new URLSearchParams(request.body ?? "");
        const user = form.get("asdf") ?? form.get("j_username");
        const login = user === null ? null : `${user} ${form.get("fdsa") ?? form.get("j_password")}`;
        if (login) logins.push(login);
        await before(login, env);
        const body = request.body?.replace(/\b(j_username|asdf)=zxabc0\d/, "$1=demo") ?? null;
        return university.text({ ...request, body });
      },
      download: (request) => university.download(request),
      clearCookies: (hosts) => university.clearCookies(hosts),
    };
    await createAppStore({ ...env.deps(MONDAY), autoRefresh: false }).close();
    await env.secrets.set("uni.username", "zxabc01");
    await env.secrets.set("uni.password", "first");
    const store = createAppStore({ ...env.deps(MONDAY), transport, autoRefresh: false });
    stores.push(store);
    await store.ready;
    return { store, account: store.actions.account, logins };
  }

  it("signs in with the login an earlier version stored", async () => {
    const { store, account, logins } = await signedInBefore(() => undefined);
    await account.refresh();
    expect(new Set(logins)).toEqual(new Set(["zxabc01 first"]));
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "verified", userName: "zxabc01" });
    // Its central data has no server here, hence "offline": the login itself is no problem.
    expect(store.getSnapshot().connections.refresh.problem).toBe("offline");
  });

  it("waits while another account is checked, and then reads for that one", async () => {
    let checking = false;
    let askedMeanwhile = () => {};
    const asked = new Promise<void>((resolve) => (askedMeanwhile = resolve));
    const { store, account, logins } = await signedInBefore(async (login, env) => {
      if (login === "zxabc02 second" && !checking) {
        checking = true;
        // The refresh's requests, were there any, come now; none within this time means that it waits.
        await Promise.race([asked, new Promise((resolve) => setTimeout(resolve, 1500))]);
        checking = false;
      } else if (checking) {
        askedMeanwhile();
        await until(async () => expect(await env.secrets.get("uni.password")).toBe("second"));
      }
    });
    const second = account.saveUniLogin("zxabc02", "second");
    await until(() => expect(checking).toBe(true));
    const refreshed = account.refresh();
    expect(await second).toBe("verified");
    await refreshed;
    expect(new Set(logins)).toEqual(new Set(["zxabc02 second"]));
    const { uniLogin, refresh } = store.getSnapshot().connections;
    expect(uniLogin).toMatchObject({ state: "verified", userName: "zxabc02" });
    // As after any other refresh here: the one that waited shows no error of its own.
    expect(refresh.problem).toBe("offline");
  });
});
