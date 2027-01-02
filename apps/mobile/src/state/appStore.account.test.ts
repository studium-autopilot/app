import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { ILIAS_SESSION_SECRET, SERVICE_HOSTS, UniError, type Transport } from "@studium-autopilot/uni";
import { memorySecretStore, type SecretStore } from "../native/credentials";
import type { AppFileSystem } from "../native/files";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS });

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** The fake university, taking any `zx…` account as its one student: a real (not demo) login with documents and dates. */
function anyAccount(files: AppFileSystem): Transport {
  const university = createDemoTransport({
    clock: MONDAY,
    writeFile: (destination, bytes) => files.writeBytes(destination, bytes),
  });
  const alias = (body: string | null) => body?.replace(/\b(j_username|asdf)=zx[a-z0-9]+/g, "$1=demo") ?? null;
  return {
    text: (request) => university.text({ ...request, body: alias(request.body) }),
    download: (request) => university.download({ ...request, body: alias(request.body) }),
    clearCookies: (hosts) => university.clearCookies(hosts),
  };
}

/** `transport`, whose ILIAS doesn't answer while `down()`. */
function withoutIlias(transport: Transport, down: () => boolean): Transport {
  const guard = (url: string) => {
    if (down() && url.includes("ovidius.")) throw new UniError("network", { host: "ilias" });
  };
  return {
    ...transport,
    text: async (request) => (guard(request.url), transport.text(request)),
    download: async (request) => (guard(request.url), transport.download(request)),
  };
}

function filesUnder(dir: string): string[] {
  try {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

it("has read ILIAS only after a refresh that reached it, whatever refreshes came between", async () => {
  const env = createTestEnvironment();
  const deps = env.deps(MONDAY);
  let down = false;
  const store = createAppStore({
    ...deps,
    transport: withoutIlias(anyAccount(deps.files), () => down),
    autoRefresh: false,
  });
  stores.push(store);
  await store.ready;
  const refresh = () => store.getSnapshot().connections.refresh;
  expect(await store.actions.account.saveUniLogin("zxabc01", "pw")).toBe("verified");
  down = true;
  await store.actions.account.refresh();
  await store.actions.account.refresh();
  expect(refresh().feedsReadAt.alma).toBe(MONDAY.now());
  expect(refresh().documentsReadAt).toBeNull();
  await store.actions.account.refresh("central");
  expect(refresh().documentsReadAt).toBeNull();
  down = false;
  await store.actions.account.refresh();
  expect(refresh().documentsReadAt).toBe(MONDAY.now());
});

describe("another university account on the same device", () => {
  it("forgets the account before's documents, dates and sending address when another signs in, and all of it on signing out", async () => {
    const env = createTestEnvironment();
    const deps = env.deps(MONDAY);
    const store = createAppStore({ ...deps, transport: anyAccount(deps.files), autoRefresh: false });
    stores.push(store);
    await store.ready;
    // The first start's fetch of the central data says nothing about ILIAS.
    const documentsReadAt = () => store.getSnapshot().connections.refresh.documentsReadAt;
    await store.actions.account.refresh("central");
    expect(documentsReadAt()).toBeNull();
    expect(await store.actions.account.saveUniLogin("zxabc01", "pw")).toBe("verified");
    await store.actions.account.refresh();
    expect(documentsReadAt()).toBe(MONDAY.now());
    const documents = join(env.root, "Documents");
    expect(filesUnder(documents).length).toBeGreaterThan(5);
    await store.actions.mail.setMailFrom("anna@student.uni-tuebingen.de");
    const read = () => store.getSnapshot().connections.refresh.feedsReadAt;
    expect(read()).toEqual({ ilias: MONDAY.now(), alma: MONDAY.now() });
    // The central data are offline in tests: the refresh ends with a problem, which the account's sign-out clears.
    expect(store.getSnapshot().connections.refresh.problem).not.toBeNull();

    expect(await store.actions.account.saveUniLogin("zxabc02", "pw")).toBe("verified");
    expect(filesUnder(documents)).toEqual([]);
    expect(read()).toEqual({ ilias: null, alma: null });
    expect(documentsReadAt()).toBeNull();
    expect(await env.secrets.get("mail.from")).toBeNull();
    expect(await store.actions.mail.mailFrom()).toBeNull();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ userName: "zxabc02" });

    await store.actions.account.refresh();
    expect(filesUnder(documents).length).toBeGreaterThan(5);
    await store.actions.account.removeUniLogin();
    expect(filesUnder(documents)).toEqual([]);
    expect(store.getSnapshot().connections.refresh).toMatchObject({ lastSuccessAt: null, problem: null, closed: null });
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ userName: null });
  });
});

/** `university` that keeps the ILIAS session of the account it let in last in the Keychain, as the device's transport does. */
function keepingSession(university: Transport, secrets: SecretStore): Transport {
  return {
    ...university,
    async text(request) {
      const answer = await university.text(request);
      const account = /j_username=(zx[a-z0-9]+)/.exec(request.body ?? "")?.[1];
      if (account) await secrets.set(ILIAS_SESSION_SECRET, `session of ${account}`);
      return answer;
    },
    async clearCookies(hosts) {
      await university.clearCookies(hosts);
      if (SERVICE_HOSTS.ilias.some((host) => hosts.includes(host))) await secrets.delete(ILIAS_SESSION_SECRET);
    },
  };
}

/** A Keychain in which one change of the login never ends: what the app has done by then is what a kill there leaves. */
function endingAt(change: string) {
  const kept = memorySecretStore();
  const state = { armed: false };
  let arrived: () => void = () => undefined;
  const reached = new Promise<void>((resolve) => (arrived = resolve));
  const secrets: SecretStore = {
    ...kept,
    set: (key, value) => stop(`set ${key}`) ?? kept.set(key, value),
    delete: (key) => stop(`delete ${key}`) ?? kept.delete(key),
  };
  function stop(now: string): Promise<void> | null {
    if (!state.armed || now !== change) return null;
    arrived();
    return new Promise(() => undefined);
  }
  return { secrets, state, reached };
}

describe("the app ends while another account signs in", () => {
  it.each(["delete uni.username", "delete uni.password", "set uni.username", "set uni.password"])(
    "leaves neither the new account's session to the old login nor the old one's documents to the new (%s)",
    async (change) => {
      const { secrets, state, reached } = endingAt(change);
      const env = createTestEnvironment({ secrets });
      const deps = env.deps(MONDAY);
      const open = async () => {
        const transport = keepingSession(anyAccount(deps.files), secrets);
        const store = createAppStore({ ...deps, transport, autoRefresh: false });
        await store.ready;
        return store;
      };
      const killed = await open();
      expect(await killed.actions.account.saveUniLogin("zxabc01", "pw")).toBe("verified");
      await killed.actions.account.refresh();
      expect(await secrets.get(ILIAS_SESSION_SECRET)).toBe("session of zxabc01");
      state.armed = true;
      void killed.actions.account.saveUniLogin("zxabc02", "pw");
      await reached;
      // The former account's session went before the new login was sent.
      expect(await secrets.get(ILIAS_SESSION_SECRET)).toBe("session of zxabc02");

      state.armed = false;
      const next = await open();
      stores.push(next);
      expect(await secrets.get(ILIAS_SESSION_SECRET)).toBeNull();
      expect(filesUnder(join(env.root, "Documents"))).toEqual([]);
      expect(await next.actions.account.saveUniLogin("zxabc02", "pw")).toBe("verified");
      expect(await secrets.get(ILIAS_SESSION_SECRET)).toBe("session of zxabc02");
    },
  );

  it("keeps no session of credentials ILIAS turned down", async () => {
    const { secrets } = endingAt("nothing");
    const deps = createTestEnvironment({ secrets }).deps(MONDAY);
    // The fake university's IdP rejects every user name but "demo".
    const transport = keepingSession(createDemoTransport({ clock: MONDAY }), secrets);
    const store = createAppStore({ ...deps, transport, autoRefresh: false });
    stores.push(store);
    expect(await store.actions.account.saveUniLogin("zxabc02", "typo")).toBe("rejected");
    expect(await secrets.get(ILIAS_SESSION_SECRET)).toBeNull();
  });
});
