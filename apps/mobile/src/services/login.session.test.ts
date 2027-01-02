import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import {
  ILIAS_SESSION_SECRET,
  createCookieJar,
  createFetchTransport,
  createKeptSession,
  type SessionStore,
  type Transport,
} from "@studium-autopilot/uni";
import { openNodeDb } from "../data/testing/nodeDb";
import { memorySecretStore, type SecretStore } from "../native/credentials";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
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
