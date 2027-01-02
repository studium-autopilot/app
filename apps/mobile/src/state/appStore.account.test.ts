import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { UniError, type Transport } from "@studium-autopilot/uni";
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
